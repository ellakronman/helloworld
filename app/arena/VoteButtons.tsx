"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Props = { captionId: string; userId: string | null; initialVote: number | null; initialScore: number };

export default function VoteButtons({ captionId, userId, initialVote, initialScore }: Props) {
    const [currentVote, setCurrentVote] = useState(initialVote);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const busy = useRef(false);
    const score = initialScore - (initialVote ?? 0) + (currentVote ?? 0);

    async function vote(value: 1 | -1 | null) {
        if (!userId || busy.current) return;
        busy.current = true;
        setWorking(true);
        setError("");
        setNotice("");
        try {
            const supabase = createClient();
            const {data: {user}} = await supabase.auth.getUser();
            if (!user || user.id !== userId) throw new Error("Sign in again to vote.");
            const next = value === currentVote ? null : value;
            const existing = await supabase.from("votes").select("value")
                .eq("user_id", user.id).eq("caption_id", captionId).maybeSingle();
            if (existing.error) throw existing.error;
            const query = next === null
                ? supabase.from("votes").delete().eq("user_id", user.id).eq("caption_id", captionId)
                : existing.data
                    ? supabase.from("votes").update({value: next}).eq("user_id", user.id).eq("caption_id", captionId)
                    : supabase.from("votes").insert({user_id: user.id, caption_id: captionId, value: next});
            const result = await query.select("value");
            if (result.error) throw result.error;
            if (next !== null && result.data?.length !== 1) throw new Error("Vote was not saved.");
            if (next === null && existing.data && result.data?.length !== 1) throw new Error("Vote was not removed.");
            setCurrentVote(next);
            setNotice(next === null ? "VOTE REMOVED" : "VOTE RECORDED");
        } catch (err) {
            console.error("Vote error:", err);
            setError("Could not change your vote. Refresh and try again.");
        } finally {
            busy.current = false;
            setWorking(false);
        }
    }

    return <>
        <span className="score" aria-live="polite">{score > 0 ? "+" : ""}{score} PTS</span>
        {!userId ? <p className="signInMessage">Sign in to vote</p> : <>
            <div className="voteButtons">
                <button type="button" className={`voteButton ${currentVote === 1 ? "selected" : ""}`}
                    aria-pressed={currentVote === 1} disabled={working} onClick={() => vote(1)}>FUNNIER ↑</button>
                <button type="button" className={`voteButton ${currentVote === -1 ? "selected" : ""}`}
                    aria-pressed={currentVote === -1} disabled={working} onClick={() => vote(-1)}>NOT IT ↓</button>
                {currentVote !== null && <button type="button" className="voteButton" disabled={working} onClick={() => vote(null)}>UNDO VOTE</button>}
            </div>
            <p className="voteNotice" role="status">{working ? "SAVING..." : notice}</p>
            {error && <p className="voteError" role="alert">{error}</p>}
        </>}
    </>;
}
