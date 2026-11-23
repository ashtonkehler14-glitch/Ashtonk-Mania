// The public download is the current client with the same embedded assets as HtmlFile.build().
import { readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
export function buildDownload(page, files, publicDir) {
  const types = { '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif', '.svg':'image/svg+xml', '.wav':'audio/wav', '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.ttf':'font/ttf', '.woff2':'font/woff2', '.json':'application/json', '.js':'text/javascript', '.txt':'text/plain' };
  const assets = Object.fromEntries(files.map(path=>[path,`data:${types[extname(path)] || 'application/octet-stream'};base64,${readFileSync(join(publicDir,path)).toString('base64')}`]));
  for (const [path,data] of Object.entries(assets)) page=page.split(`url(${path})`).join(`url("${data}")`).split(`href="${path}"`).join(`href="${data}"`);
  page=page.replace(/<link rel="manifest"[^>]*>\n?/,'');
  const server = process.env.AM_DOWNLOAD_SERVER || 'https://v2-ashtonkmania.lokaux.workers.dev/';
  if (!/^https?:\/\//.test(server)) throw Error('AM_DOWNLOAD_SERVER must be a website URL');
  const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
  const config=`<script>window.AM_SERVER=${json(new URL('/',server).href)};window.AM_ASSETS=${json(assets)};</script>\n`;
  const at=page.lastIndexOf('<script>\n"use strict"');
  if(at<0)throw Error('The download cannot find the game script');
  return page.slice(0,at)+config+page.slice(at);
}
