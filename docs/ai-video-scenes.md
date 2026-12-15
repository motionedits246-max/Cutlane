# AI motion video

A configured AI provider designs an original scene for the request. It sends a bounded, declarative HTML document rooted at `<cutlane-video>`. Cutlane draws it locally and encodes an actual WebM clip. The scene can use timed cuts, animated typography, perspective-projected shapes and keyframes. It does not generate photorealistic footage.

Model output is not executed as a page. The parser accepts only supported scene, layer and numeric attributes. It does not run scripts, apply arbitrary CSS, or load URLs. Generated WebM files on Windows are saved in the app's local data directory, independent of the disposable cache. The project references the generated file just like imported media, and Collect project can copy it together with the other source files. Browser preview can play a generated clip during the session but does not promise durable native files.

If the provider returns incomplete JSON, Cutlane retries the request once before applying any edit. A failed response or an offline request does not add a substitute animation. Generating a replacement also leaves the earlier clip intact until the user chooses to remove it.
