"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function UploadForm() {
    const router = useRouter();
    const inputRef = useRef<HTMLInputElement>(null);

    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [working, setWorking] = useState(false);
    const busy = useRef(false);
    const [draft, setDraft] = useState<{imageUrl: string; description?: string; proof?: string} | null>(null);
    const [captions, setCaptions] = useState<string[]>([]);
    const [selected, setSelected] = useState<number[]>([]);
    const [ticket, setTicket] = useState("");
    const [status, setStatus] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    function chooseFile(selectedFile: File | null) {
        if (!selectedFile || busy.current) return;

        if (!["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type) || selectedFile.size > 4_000_000) {
            setError("Choose a JPG, PNG or WEBP under 4 MB.");
            return;
        }

        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }

        setFile(selectedFile);
        setDraft(null);
        setCaptions([]);
        setSelected([]);
        setTicket("");
        setPreviewUrl(URL.createObjectURL(selectedFile));
        setStatus(null);
        setError(null);
    }

    async function post(url: string, body: object | FormData) {
        const response = await fetch(url, body instanceof FormData
            ? { method: "POST", body }
            : { method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Please try again.");
        return data;
    }

    async function enterFight() {
        if (!file || busy.current) return;
        busy.current = true;
        setWorking(true);
        setError(null);
        try {
            let current = draft;
            if (!current) {
                setStatus("THROWING IT INTO THE RING...");
                const form = new FormData();
                form.append("file", file);
                const uploaded = await post("/api/caption-image", form);
                current = { imageUrl: uploaded.imageUrl };
                setDraft(current);
            }
            if (!current.description || !current.proof) {
                setStatus("LOOKING AT IT...");
                const described = await post("/api/describe-image", { imageUrl: current.imageUrl });
                current = { ...current, description: described.description, proof: described.proof };
                setDraft(current);
            }
            setStatus("WRITING BAD IDEAS...");
            const generated = await post("/api/generate-captions", {
                description: current.description, imageUrl: current.imageUrl, proof: current.proof,
            });
            setCaptions(generated.captions);
            setTicket(generated.ticket);
            setSelected(generated.captions.map((_: string, index: number) => index));
            setStatus("PICK YOUR CONTENDERS.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong.");
            setStatus("YOUR PHOTO IS STILL HERE. TRY AGAIN.");
        } finally {
            busy.current = false;
            setWorking(false);
        }
    }

    async function save() {
        if (busy.current || !ticket || !selected.length) return;
        busy.current = true;
        setWorking(true);
        setError(null);
        setStatus("SIGNING THE FIGHT CARD...");
        try {
            await post("/api/save-generation", { ticket, selected });
            setStatus("CONTENDERS SAVED.");
            router.push("/arena");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not save. Try again.");
            setStatus("YOUR SELECTION IS STILL HERE.");
            busy.current = false;
            setWorking(false);
        }
    }

    return (
        <section className="entryArea">
            <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={working}
                className="hiddenFileInput"
                onChange={(event) => {
                    chooseFile(event.target.files?.[0] ?? null);
                }}
            />

            {!previewUrl ? (
                <button
                    type="button"
                    className="dropZone"
                    onClick={() => inputRef.current?.click()}
                >
                    <span className="dropNumber">01</span>

                    <span className="dropMain">
            CHOOSE
            <br />
            YOUR
            <br />
            FIGHTER
          </span>

                    <span className="dropHint">
            JPG / PNG / WEBP
            <br />
            CLICK TO SELECT
          </span>
                </button>
            ) : (
                <div className="selectedPhoto">
                    <div className="previewFrame">
                        <img
                            src={previewUrl}
                            alt="Selected challenger"
                            className="previewImage"
                        />

                        <span className="previewStamp">READY?</span>
                    </div>

                    <div className="photoControls">
                        <div>
                            <p className="selectedLabel">SELECTED FIGHTER</p>
                            <p className="fileName">{file?.name}</p>
                        </div>

                        <button
                            type="button"
                            className="changeButton"
                            onClick={() => inputRef.current?.click()}
                            disabled={working}
                        >
                            CHANGE PHOTO
                        </button>
                    </div>
                </div>
            )}

            {captions.length > 0 && (
                <fieldset className="captionReview" disabled={working}>
                    <legend>CHOOSE YOUR CONTENDERS</legend>
                    <p>Select the captions you want to enter. {selected.length} of {captions.length} selected.</p>
                    {captions.map((caption, index) => (
                        <label key={index} className={selected.includes(index) ? "reviewChoice chosen" : "reviewChoice"}>
                            <input type="checkbox" checked={selected.includes(index)}
                                onChange={() => setSelected(previous => previous.includes(index)
                                    ? previous.filter(value => value !== index) : [...previous, index])}/>
                            <span>{caption}</span>
                        </label>
                    ))}
                    <button type="button" className="changeButton" onClick={enterFight}>REGENERATE CAPTIONS ↻</button>
                </fieldset>
            )}
            <div className="entryFooter">
                <div className="statusArea">
                    {working && <span className="statusDot" />}

                    <p className="statusText" role="status">
                        {status ??
                            (file
                                ? "THE RING IS READY."
                                : "NO FIGHTER SELECTED YET.")}
                    </p>
                </div>

                <button
                    type="button"
                    className="enterButton"
                    onClick={captions.length ? save : enterFight}
                    disabled={!file || working || (captions.length > 0 && selected.length === 0)}
                >
                    {working ? "FIGHT IN PROGRESS..." : captions.length ? `SAVE ${selected.length} SELECTED →` : "GENERATE CAPTIONS →"}
                </button>
            </div>

            {error && <p className="uploadError" role="alert">ERROR / {error}</p>}
        </section>
    );
}