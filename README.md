<p align="center">
  <img src="public/favicon.svg" alt="X Termite &amp; Pest Control" width="88">
</p>

# X Termite & Pest Control

**English** · [简体中文](README.zh-CN.md)

A bilingual website for an Adelaide pest control business. Visitors can compare termite inspections, baiting and monitoring, and general pest treatments, then request a quote by phone, text, email or WeChat.

The site serves static HTML, CSS and JavaScript through Nginx. Both language versions work on desktop and mobile. Switching languages keeps the current section in view.

## Run locally

From the repository root, build the Docker image and start the web server.

```sh
docker build -t xtermitepest-docker .
docker run --rm -p 127.0.0.1:8080:80 xtermitepest-docker
```

Open the [English homepage](http://127.0.0.1:8080/) or the [Simplified Chinese homepage](http://127.0.0.1:8080/zh.html). Press Ctrl+C to stop the server.

## Update the site

| File | Purpose |
| --- | --- |
| [public/index.html](public/index.html) | English content and contact links |
| [public/zh.html](public/zh.html) | Simplified Chinese content and contact links |
| [public/style.css](public/style.css) | Shared layout, typography and responsive styles |
| [public/language.js](public/language.js) | Language switching and section navigation |
| [brand/](brand/) | Editable Illustrator and SVG logo files |
| [Dockerfile](Dockerfile) | Copies the contents of `public/` into the Nginx image |

Keep section IDs in sync across both pages. The Chinese fonts are subsetted, so check that any new characters display correctly. Rebuild the image and restart the container to preview changes.
