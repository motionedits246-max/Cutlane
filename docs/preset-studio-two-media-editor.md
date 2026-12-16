# Preset Studio: two-source editor

From an open project choose **Menu → Preset Studio**. Studio is a separate editing draft, not a filter form. It uses the same Media bin, Viewer, timeline, Properties, keyframe graph, effects, text, Color, Audio, and export controls as the main Cutlane editor. It starts empty. Import up to two separate source files, drag them onto the timeline, and edit as usual. Multiple timeline clips may reference those sources; background-cutout and reverse derivatives don't consume additional source slots. To change the two source files, replace or remove them before adding others.

**Back from Preset Studio** returns to the original project, selection and playhead. Reopen Studio to resume its in-session draft and Undo history. On Windows, use **Menu → Save project as** to keep a draft on disk and **Export** to render. Preset starters remain optional under **Menu → Preset starters**. To use a starter on the main project directly, choose **Menu → Apply preset starter to this project** without entering Studio.

## Share source assets

In **Media**, use **Export assets XML** to write a versioned `.cutlane-assets.xml` with the actual original media bytes, not machine-specific file paths. Another Cutlane user can open Studio and use **Import assets XML** to put the files in their Media bin, with the same available-slot check. This is Cutlane’s asset format, not Final Cut XML and not a timeline edit list. It deliberately does not include the timeline, undo history, generated cutouts, or rendering settings. Save the Studio project or render the video separately. PNG, JPEG, WebP, MP4 and WebM sources are supported in this portable format, up to 24 MiB combined. Regular media imports are not subject to that XML size limit.

This draft does not yet serialize every custom timeline operation as a portable preset with rebindable inputs. Existing starter-preset import/export is unchanged.
