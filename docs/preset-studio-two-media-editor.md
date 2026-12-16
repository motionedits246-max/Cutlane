# Preset Studio: two-source editor

From an open project choose **Menu → Preset Studio**. Studio is a separate editing draft, not a filter form. It uses the same Media bin, Viewer, timeline, Properties, keyframe graph, effects, text, Color, Audio, and export controls as the main Cutlane editor. It starts empty. Import up to two separate source files, drag them onto the timeline, and edit as usual. Multiple timeline clips may reference those sources; background-cutout and reverse derivatives don't consume additional source slots. To change the two source files, replace or remove them before adding others.

**Back from Preset Studio** returns to the original project, selection and playhead. Reopen Studio to resume its in-session draft and Undo history. On Windows, use **Menu → Save project as** to keep a draft on disk and **Export** to render. Preset starters remain optional under **Menu → Preset starters**. To use a starter on the main project directly, choose **Menu → Apply preset starter to this project** without entering Studio.

## Share source assets

In **Media** in either editor, open the **Export** icon and choose **Asset XML** or **Both assets as XML** to write a versioned `.cutlane-assets.xml` with the actual original media bytes, not machine-specific file paths. Another Cutlane user can use **Import → Assets XML…** in either editor to put the files in Media. The two-source limit applies only in Studio. In a normal project with more than two sources, select a file, then use **Export → Selected asset as XML**. This is Cutlane’s asset format, not Final Cut XML and not a timeline edit list. It deliberately does not include the timeline, undo history, generated cutouts, or rendering settings. Save the Studio project or render the video separately. PNG, JPEG, WebP, MP4 and WebM sources are supported in this portable format, up to 24 MiB combined. Regular media imports are not subject to that XML size limit.

This draft does not yet serialize every custom timeline operation as a portable preset with rebindable inputs. Existing starter-preset import/export is unchanged.

The Media Import menu also opens a portable Cutlane effect preset (`.cutlane-effect.json`) directly in the preset workspace, with A/B inputs cleared. In the normal Video Editor the separate **Timeline XML (.fcpxml)** entries use Cutlane’s existing Final Cut timeline interchange. Studio-only actions such as removing source media, optimizing and relinking are grouped under the selected clip’s **…** in Media.
