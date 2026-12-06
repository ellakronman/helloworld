import { put } from "@vercel/blob";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
        return Response.json(
            { error: "You must be signed in to upload an image." },
            { status: 401 }
        );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
        return Response.json(
            { error: "No image was provided." },
            { status: 400 }
        );
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4_000_000) {
        return Response.json(
            { error: "Choose a JPG, PNG or WEBP under 4 MB." },
            { status: 400 }
        );
    }

    const blob = await put(
        `caption-images/${user.id}/${file.name}`,
        file,
        {
            access: "public",
            addRandomSuffix: true,
        }
    );

    return Response.json({
        imageUrl: blob.url,
    });
}