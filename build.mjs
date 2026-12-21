import {build} from "esbuild";
import {mkdir,copyFile,rm} from "node:fs/promises";
await rm("dist",{recursive:true,force:true});await mkdir("dist",{recursive:true});
await build({entryPoints:["src/main.js"],bundle:true,minify:true,platform:"browser",format:"esm",target:["es2022"],outfile:"dist/app.js",legalComments:"eof"});
for(const f of ["index.html","app.css","favicon.png"])await copyFile("src/"+f,"dist/"+f);
console.log("Static portal built in dist/");
