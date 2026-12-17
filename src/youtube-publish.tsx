import { Select } from "./select";
import { useState } from "react";
import { publishYouTube, type PublishedVideo } from "./desktop";

export function YouTubePublish({ id, projectTitle, offline }: { id: string; projectTitle: string; offline: boolean }) {
  const [visibility, setVisibility] = useState("private");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PublishedVideo>();
  return <form className="editor-form" onSubmit={async (event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const scheduled = String(fields.get("schedule") ?? "");
    const date = scheduled ? new Date(scheduled) : undefined;
    if (date && (!Number.isFinite(date.valueOf()) || date.valueOf() <= Date.now())) {
      setError("Choose a future date and time.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const video = await publishYouTube(id, {
        title: String(fields.get("title") ?? ""),
        description: String(fields.get("description") ?? ""),
        visibility,
        publishAt: date?.toISOString(),
        madeForKids: fields.get("audience") === "kids",
      });
      if (video) setResult(video);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setPending(false);
    }
  }}>
    <fieldset className="editor-form youtube-fields" disabled={pending || offline || !!result}>
      <label className="field">Title<input name="title" required maxLength={100} defaultValue={projectTitle.slice(0, 100)} /></label>
      <label className="field">Description<textarea name="description" rows={4} maxLength={5000} /></label>
      <label className="field">Visibility<Select aria-label="Visibility" value={visibility} onChange={(value) => setVisibility(value)}>
        <option value="private">Private</option>
        <option value="unlisted">Unlisted</option>
        <option value="public">Public</option>
      </Select></label>
      {visibility === "private" && <label className="field">Schedule in this computer’s time zone<input name="schedule" type="datetime-local" /></label>}
      <label className="field">Audience<Select aria-label="Audience" name="audience" required defaultValue="">
        <option value="" disabled>Choose an audience</option>
        <option value="general">General audience</option>
        <option value="kids">Made for kids</option>
      </Select></label>
      <p>Choose your Google Desktop OAuth client JSON, then authorize Cutlane in your browser. Google restricts uploads from unaudited API projects to private visibility.</p>
      <button className="primary" type="submit">Authorize and upload MP4</button>
    </fieldset>
    {offline && <p>Turn off local-only mode in Settings before uploading.</p>}
    {pending && <p role="status">Finish sign-in in your browser. Keep this window open while your export uploads.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {result && <p role="status">
      {result.publishAt ? `Scheduled for ${new Date(result.publishAt).toLocaleString()}` : `Uploaded with ${result.visibility} visibility`}.
      {" "}<a href={result.url} target="_blank" rel="noreferrer">View on YouTube</a>
    </p>}
  </form>;
}
