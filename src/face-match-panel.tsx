import { useEffect, useRef, useState } from "react";
import type { FaceMatch } from "./face-matches";
import { mediaUrl } from "./desktop";
import { timecode, type Asset } from "./model";

export function FaceMatchPanel({ reference, at, assets, fps, apply, reveal }: {
  reference: Asset; at: number; assets: Asset[]; fps: number;
  apply: (match: FaceMatch, name: string) => void; reveal: (match: FaceMatch) => void;
}) {
  const [name, setName] = useState("");
  const [matches, setMatches] = useState<FaceMatch[]>([]);
  const [review, setReview] = useState<FaceMatch>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const scan = useRef<AbortController>(undefined);
  useEffect(() => () => scan.current?.abort(), []);
  const picture = mediaUrl(reference.optimized ?? reference.proxy ?? reference.path);
  const candidate = review && mediaUrl(review.asset.optimized ?? review.asset.proxy ?? review.asset.path);
  return <div className="editor-form">
    <p className="minor-copy">Search nearby sample frames for a face that resembles the reference. Confirm each result before naming it.</p>
    {reference.kind === "image" ? <img className="assembly-preview" src={picture} alt="Face reference" />
      : <div className="assembly-preview"><video aria-label="Face reference" src={picture} muted playsInline
          onLoadedMetadata={(event) => { event.currentTarget.currentTime = at; }} /></div>}
    <button type="button" disabled={busy || !assets.length} onClick={() => {
      const request = new AbortController();
      scan.current = request;
      setMatches([]);
      setReview(undefined);
      setBusy(true);
      setNotice("Preparing the local face models…");
      void import("./face-matches").then(({findFaceMatches}) => findFaceMatches(reference, at, assets, fps, request.signal, setNotice))
        .then((results) => {
          if (request.signal.aborted) return;
          setMatches(results);
          setNotice(results.length ? `Found ${results.length} possible source matches.` : "No close match was found in the sampled frames.");
        }).catch((error: unknown) => {
          if (!request.signal.aborted) setNotice(error instanceof Error ? error.message : String(error));
        }).finally(() => { if (!request.signal.aborted) setBusy(false); });
    }}>Find similar faces</button>
    {busy && <button type="button" onClick={() => { scan.current?.abort(); setBusy(false); setNotice("Face search canceled."); }}>Cancel search</button>}
    {notice && <p role="status">{notice}</p>}
    {!!matches.length && <label className="field"><span>Name for confirmed matches</span>
      <input value={name} maxLength={64} onChange={(event) => setName(event.target.value)} />
    </label>}
    {review && candidate && <div className="assembly-preview">
      {review.asset.kind === "image" ? <img src={candidate} alt="Candidate face" />
        : <video key={review.asset.id} aria-label="Candidate face" src={candidate} muted playsInline
          onLoadedMetadata={(event) => { event.currentTarget.currentTime = review.at; }} />}
    </div>}
    <div className="subtitle-cue-list">
      {matches.map((match) => <div className="job" key={match.asset.id}>
        <strong>{match.asset.name} · {timecode(match.at, fps)}</strong>
        <button type="button" onClick={() => setReview(match)}>Preview match</button>
        {review === match && <button type="button" onClick={() => reveal(match)}>Open source frame</button>}
        <button type="button" disabled={!name.trim()} onClick={() => {
          apply(match, name.trim()); setMatches((items) => items.filter((item) => item !== match));
          setNotice(`Tagged ${match.asset.name}.`);
        }}>Confirm and tag</button>
      </div>)}
    </div>
  </div>;
}
