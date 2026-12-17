import { Select } from "./select";
import { useEffect, useRef, useState } from "react";
import * as io from "./desktop";
import { YouTubePublish } from "./youtube-publish";

const platforms: Record<io.SocialProvider, string> = {
  tikTok: "TikTok",
  instagram: "Instagram",
  x: "X",
  linkedIn: "LinkedIn",
};
const privacyLabels: Record<string, string> = {
  PUBLIC_TO_EVERYONE: "Everyone",
  MUTUAL_FOLLOW_FRIENDS: "Mutual followers",
  FOLLOWER_OF_CREATOR: "Followers",
  SELF_ONLY: "Only me",
};
const message = (reason: unknown) => reason instanceof Error ? reason.message : String(reason);

export function SocialPublish({ id, projectTitle, offline }: { id: string; projectTitle: string; offline: boolean }) {
  const [platform, setPlatform] = useState<io.SocialProvider | "youtube">("youtube");
  return <div className="editor-form">
    <label className="field">Platform
      <Select aria-label="Publishing platform" value={platform} onChange={(value) => setPlatform(value as typeof platform)}>
        <option value="youtube">YouTube</option>
        {Object.entries(platforms).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </Select>
    </label>
    {platform === "youtube" ? <YouTubePublish id={id} projectTitle={projectTitle} offline={offline} />
      : <DirectPost key={platform} provider={platform} id={id} projectTitle={projectTitle} offline={offline} />}
    <SocialJobs />
  </div>;
}

function DirectPost({ provider, id, projectTitle, offline }: {
  provider: io.SocialProvider;
  id: string;
  projectTitle: string;
  offline: boolean;
}) {
  const token = useRef("");
  const [creator, setCreator] = useState<io.SocialCreator>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [queued, setQueued] = useState(false);
  const [integrationConsent, setIntegrationConsent] = useState(false);
  const tiktok = provider === "tikTok";
  const label = platforms[provider];

  if (!creator) return <form className="editor-form" onSubmit={async (event) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("token") ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const account = await io.socialCreator(provider, value);
      token.current = value;
      setCreator(account);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }}>
    <label className="field">{label} user access token
      <input name="token" type="password" autoComplete="off" maxLength={8192} required disabled={busy || offline} />
    </label>
    <p className="minor-copy">Use a user access token with video publishing access from your authorized {label} developer app. Cutlane keeps the token in memory for this post.</p>
    <button type="submit" disabled={busy || offline}>Review connected account</button>
    {offline && <p>Turn off local-only mode to publish.</p>}
    {error && <p role="alert">{error}</p>}
  </form>;

  if (queued) return <p role="status">The post was added to the publishing queue.</p>;

  return <form className="editor-form" onSubmit={async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const scheduled = String(data.get("schedule") ?? "");
    const date = scheduled ? new Date(scheduled) : undefined;
    if (date && (!Number.isFinite(date.valueOf()) || date.valueOf() <= Date.now())) {
      setError("Choose a future publish time.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await io.startSocialPost(id, {
        provider, creatorId: creator.id, accessToken: token.current,
        title: String(data.get("title") ?? ""), description: String(data.get("description") ?? ""),
        publishAt: date?.toISOString(), privacy: tiktok ? String(data.get("privacy") ?? "") : undefined,
        comments: data.has("comments"), duet: data.has("duet"), stitch: data.has("stitch"),
        ownBrand: data.has("ownBrand"), paidPartnership: data.has("branded"),
      });
      token.current = "";
      setQueued(true);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }}>
    <p>Posting to {creator.name} on {label}</p>
    <label className="field">Title<input name="title" defaultValue={projectTitle.slice(0, 100)} required maxLength={100} /></label>
    <label className="field">Description<textarea name="description" rows={3} maxLength={3000} /></label>
    {tiktok && <>
      <label className="field">Visibility
        <Select aria-label="Post visibility" name="privacy" defaultValue="" required>
          <option value="" disabled>Choose who can view this post</option>
          {creator.privacyOptions.map((value) => <option key={value} value={value}>{privacyLabels[value]}</option>)}
        </Select>
      </label>
      {creator.maxSeconds && <p className="minor-copy">This account accepts videos up to {creator.maxSeconds} seconds.</p>}
      {[["comments", "Allow comments", creator.commentDisabled], ["duet", "Allow duets", creator.duetDisabled],
        ["stitch", "Allow stitches", creator.stitchDisabled], ["ownBrand", "This post promotes my own business", false],
        ["branded", "This post is a paid partnership", false]].map(([name, label, disabled]) =>
        <label key={String(name)} className="field-check"><input name={String(name)} type="checkbox" disabled={!!disabled} /> {label}</label>)}
      <p className="minor-copy">By posting, you accept TikTok’s Music Usage Confirmation and its branded content policies.</p>
    </>}
    <label className="field">Publish time in this computer’s time zone
      <input name="schedule" type="datetime-local" />
    </label>
    <p className="minor-copy">Leave the time blank to publish now. For future posts, keep Cutlane and this computer running until the post is sent.</p>
    <label className="field-check"><input type="checkbox" required checked={integrationConsent}
      onChange={(event) => setIntegrationConsent(event.currentTarget.checked)} /> I authorize this export and its details to be sent to {label}.</label>
    <div className="property-tools">
      <button type="submit" className="primary" disabled={busy || offline || !integrationConsent || tiktok && !creator.privacyOptions.length}>Send to publishing queue</button>
      <button type="button" disabled={busy} onClick={() => { token.current = ""; setCreator(undefined); }}>Change account</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function SocialJobs() {
  const [jobs, setJobs] = useState<io.SocialJob[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const refresh = () => { void io.listSocialJobs().then((items) => { if (live) setJobs(items); }).catch(() => {}); };
    refresh();
    const timer = window.setInterval(refresh, 1100);
    return () => { live = false; window.clearInterval(timer); };
  }, []);
  if (!jobs.length) return null;
  return <section aria-label="Publishing queue" className="editor-form">
    <h3>Publishing queue</h3>
    {jobs.map((job) => <article className="job" key={job.id}>
      <strong>{job.title} · {platforms[job.provider]}</strong>
      <small>{job.state}{job.publishAt ? ` · ${new Date(job.publishAt).toLocaleString()}` : ""}</small>
      {job.detail && <p className={job.state === "failed" ? "error" : ""}>{job.detail}</p>}
      {job.state === "scheduled" && <button type="button" onClick={() => void io.cancelSocialJob(job.id)
        .then(() => io.listSocialJobs()).then(setJobs).catch((reason) => setError(message(reason)))}>Cancel scheduled post</button>}
    </article>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}
