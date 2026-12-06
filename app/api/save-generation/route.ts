import { readDraft, selectCaptions } from "@/lib/caption-draft";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return Response.json(
            { error: "You must be signed in." },
            { status: 401 }
        );
    }

    const body = await request.json();
    const draft = readDraft(body.ticket, user.id);
    const captions = draft?.captions ? selectCaptions(draft.captions, body.selected) : null;
    if (!draft || !captions) {
        return Response.json({error: "Invalid or expired selection. Regenerate captions."}, {status: 400});
    }
    const { imageUrl, description } = draft;

    // A sequential retry after a successful save must not create a second fight.
    const {data: existing, error: lookupError} = await supabase.from("images")
        .select("id").eq("user_id", user.id).eq("image_url", imageUrl).limit(1);
    if (lookupError) return Response.json({error: "Could not check existing save."}, {status: 500});
    if (existing?.length) {
        const {data: previous, error: previousError} = await supabase.from("captions")
            .select("text").eq("image_id", existing[0].id);
        if (!previousError && previous && previous.length === captions.length &&
            [...previous.map(row => row.text)].sort().join("\\n") === [...captions].sort().join("\\n")) {
            return Response.json({imageId: existing[0].id});
        }
        return Response.json({error: "This photo already has a saved fight. Return to the arena."}, {status: 409});
    }

    // Insert the image using the authenticated user's normal Supabase client.
    // Our images RLS policy requires user_id to equal auth.uid().
    const { data: image, error: imageError } = await supabase
        .from("images")
        .insert({
            user_id: user.id,
            image_url: imageUrl,
            description,
        })
        .select("id")
        .single();

    if (imageError || !image) {
        console.error("Image database error:", imageError);

        return Response.json(
            { error: "Failed to save image." },
            { status: 500 }
        );
    }

    // Users intentionally do not have permission to create arbitrary captions.
    // This trusted server endpoint inserts only the captions produced by our
    // generation pipeline.
    const admin = createAdminClient();

    const { error: captionsError } = await admin.from("captions").insert(
        captions.map((caption: string) => ({
            image_id: image.id,
            text: caption.trim(),
        }))
    );

    if (captionsError) {
        console.error("Caption database error:", captionsError);

        // Avoid leaving behind an image with no captions.
        await supabase.from("images").delete().eq("id", image.id);

        return Response.json(
            { error: "Failed to save captions." },
            { status: 500 }
        );
    }

    return Response.json({
        imageId: image.id,
    });
}