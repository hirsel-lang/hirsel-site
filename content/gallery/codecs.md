+++
title   = "Media codecs"
group   = "compute"
order   = 10
status  = "library"
kicker  = "library · hirsel-lang/codecs · Foreign"
summary = "AV1, Opus and H.264; JPEG and WebP images; YUV conversion, CMAF/HLS/DASH packaging, thumbnails and transcoding. The native decoders and encoders sit behind explicit `Foreign` grants, so a package that uses them says so in its dependency row."

[visual]
kind    = "diagram"
name    = "codecs-boundary"
caption = "Pure Hirsel packages on one side, native libraries behind Foreign grants on the other. The grant is the only way across."

[[proof]]
value  = "11"
label  = "packages"
source = "[codecs README](https://github.com/hirsel-lang/codecs#readme)"

[[proof]]
value  = "7"
label  = "native libraries, each named in NOTICES"
source = "[codecs NOTICES](https://github.com/hirsel-lang/codecs/blob/main/NOTICES.md)"

[[proof]]
value  = "CMAF · HLS · DASH"
label  = "video_packager outputs"
source = "[codecs README](https://github.com/hirsel-lang/codecs#readme)"

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/codecs"

[[links]]
label = "Foreign spec"
href  = "/docs/spec/foreign/"
+++
