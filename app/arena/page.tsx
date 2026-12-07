import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import VoteButtons from "./VoteButtons";
import "./arena.css";

const PAGE_SIZE = 12;
export default async function ArenaPage({searchParams}: {searchParams: Promise<{page?: string}>}) {
    const raw = Number((await searchParams).page ?? 1);
    const page = Number.isSafeInteger(raw) && raw > 0 && raw <= 1000 ? raw : 1;
    const offset = (page - 1) * PAGE_SIZE;
    const supabase = await createClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();

    const { data: images, error: imagesError } = await supabase
        .from("images")
        .select("id, image_url, created_at")
        .order("created_at", { ascending: false }).order("id", {ascending: false}).range(offset, offset + PAGE_SIZE);

    if (imagesError) {
        console.error("Images fetch error:", imagesError);
    }

    const visibleImages = (images ?? []).slice(0, PAGE_SIZE);
    const { data: captions, error: captionsError } = visibleImages.length ? await supabase
        .from("captions")
        .select("id, image_id, text").in("image_id", visibleImages.map(image => image.id)).order("id") : {data: [], error: null};

    if (captionsError) {
        console.error("Captions fetch error:", captionsError);
    }

    const { data: votes, error: votesError } = captions?.length ? await supabase
        .from("votes")
        .select("user_id, caption_id, value").in("caption_id", captions.map(caption => caption.id)) : {data: [], error: null};

    if (votesError) {
        console.error("Votes fetch error:", votesError);
    }

    return (
        <main className="arena">
            <header className="arenaHeader">
                <h1 className="logo"><Link href="/" className="arenaHomeLink" aria-label="Caption Fight Club home">
                    CAPTION
                    <br />
                    FIGHT CLUB
                </Link></h1>

                <div className="headerRight">
                    <p>
                        Your favorite captions enter.
                        <br />
                        The internet decides who leaves funny.
                    </p>

                    {user ? (
                        <a href="/upload" className="throwButton">
                            THROW A PHOTO INTO THE RING →
                        </a>
                    ) : (
                        <Link href="/" className="throwButton">
                            SIGN IN TO ENTER →
                        </Link>
                    )}
                </div>
            </header>

            {imagesError || captionsError || votesError ? (
                <p className="emptyArena" role="alert">COULD NOT LOAD THE FIGHTS. <a href={`/arena?page=${page}`}>TRY AGAIN</a></p>
            ) : visibleImages.length === 0 ? (
                <p className="emptyArena">NO FIGHTS YET.</p>
            ) : (
                visibleImages.map((image, fightIndex) => {
                    const imageCaptions =
                        captions?.filter(
                            (caption) => caption.image_id === image.id
                        ) ?? [];

                    return (
                        <section className="fight" key={image.id}>
                            <p className="fightNumber">
                                FIGHT #{String(offset + fightIndex + 1).padStart(2, "0")}
                            </p>

                            <div className="photoWrap">
                                <img
                                    src={image.image_url}
                                    alt="Caption fight"
                                    className="fightPhoto"
                                    loading={fightIndex === 0 ? "eager" : "lazy"}
                                    decoding="async"
                                    width={640} height={480}
                                />
                            </div>

                            {imageCaptions.map((caption, captionIndex) => {
                                const captionVotes =
                                    votes?.filter(
                                        (vote) => vote.caption_id === caption.id
                                    ) ?? [];

                                const score = captionVotes.reduce(
                                    (total, vote) => total + vote.value,
                                    0
                                );

                                const currentUserVote = user
                                    ? captionVotes.find(
                                    (vote) => vote.user_id === user.id
                                )?.value ?? null
                                    : null;

                                return (
                                    <article
                                        key={caption.id}
                                        className={`captionContender position${captionIndex}`}
                                    >
                    <span className="captionNumber">
                      CONTENDER {String(captionIndex + 1).padStart(2, "0")}
                    </span>

                                        <p
                                            className="captionText"
                                            style={{
                                                fontWeight: score > 0 ? 900 : 700,
                                                opacity: score < 0 ? 0.6 : 1,
                                            }}
                                        >
                                            {caption.text}
                                        </p>

                                        <div className="voteArea">
                      

                                            <VoteButtons
                                                captionId={caption.id}
                                                userId={user?.id ?? null}
                                                initialVote={currentUserVote}
                                                initialScore={score}
                                            />
                                        </div>
                                    </article>
                                );
                            })}
                        </section>
                    );
                })
            )}
            <nav className="arenaPagination" aria-label="Fight pages">
                {page > 1 && <a className="throwButton" href={`/arena?page=${page-1}`}>← NEWER FIGHTS</a>}
                {images && images.length > PAGE_SIZE && <a className="throwButton" href={`/arena?page=${page+1}`}>OLDER FIGHTS →</a>}
            </nav>
        </main>
    );
}