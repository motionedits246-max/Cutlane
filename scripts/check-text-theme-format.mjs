import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";
const vite=await createServer({server:{middlewareMode:true},appType:"custom",logLevel:"silent"});
const {TEXT_THEME_EXAMPLE,TEXT_THEME_CAPTION_EXAMPLE,TEXT_THEME_XML_EXAMPLE,exportTextThemeXml,
  parseTextTheme,compileTextTheme}=await vite.ssrLoadModule("/src/text-theme-format.ts");
const {applyTextThemeMotion}=await vite.ssrLoadModule("/src/text-theme-motion.ts");
const {emptyProject,newClip}=await vite.ssrLoadModule("/src/model.ts");
try {
  test("HTML and XML become identical native text, colors and animation",()=>{
    const title=parseTextTheme(TEXT_THEME_EXAMPLE);
    const xml=parseTextTheme(exportTextThemeXml(TEXT_THEME_EXAMPLE));
    assert.deepEqual(title,xml);
    const a=compileTextTheme(title,"नमस्ते 👩‍💻");
    assert.equal(a.text,"LIVE · नमस्ते 👩‍💻");
    assert.equal(a.fontSize,8);
    assert.equal(a.textVisual.align,"center");
    assert.equal(a.textVisual.font,"sans");
    assert.deepEqual(a.textVisual.rich.spans.map(({from,to,color})=>[from,to,color]),[[0,7,"#71d5e4"],[7,a.text.length,"#f5f7ff"]]);
    const project=emptyProject();
    const original=newClip(project.tracks.find(t=>t.kind==="text"),0);
    const applied=applyTextThemeMotion(original,title.motion);
    assert.deepEqual(applied.keys.map(({at,opacity})=>[at,opacity]),[[0,0],[.96,100],[4,100]]);
    assert.deepEqual(parseTextTheme(TEXT_THEME_CAPTION_EXAMPLE),parseTextTheme(TEXT_THEME_XML_EXAMPLE));
  });
  test("word colors preserve caption text, punctuation, whitespace and graphemes",()=>{
    const style=parseTextTheme('<div style="-cutlane-word-colors:#ffcc33 #fff #52efc8; background-color:#123">{{text}}</div>');
    const cue="One,  two\nthree four 👩‍💻";
    const clip=compileTextTheme(style,cue);
    assert.equal(clip.text,cue);
    assert.equal(clip.textBox,true);
    assert.equal(clip.textVisual.boxColor,"#112233");
    assert.deepEqual(clip.textVisual.rich.spans.map(s=>[cue.slice(s.from,s.to),s.color]),
      [["One,  ","#ffcc33"],["two\n","#ffffff"],["three ","#52efc8"],["four 👩‍💻","#ffcc33"]]);
    assert.throws(()=>compileTextTheme(style,"one ".repeat(130)),/128/);
  });
  test("blocks script, URLs, invalid CSS and XML; template replacement stays data",()=>{
    for(const value of [
      '<script>alert(1)</script><div>{{text}}</div>','<div><img src="x">{{text}}</div>',
      '<div onclick="bad()">{{text}}</div>','<style>@import "x";</style><div>{{text}}</div>',
      '<div style="color:url(x)">{{text}}</div>','<div style="font-size:9000%">{{text}}</div>',
      '<div style="-cutlane-word-colors:#abc">{{text}}</div>','<div><span style="font-size:8%">{{text}}</span></div>',
      '<div>&external;{{text}}</div>','<div>{{text}}{{text}}</div>','<div>Missing slot</div>',
      '<div><span>{{text}}</div>','<div><div>{{text}}</div></div>','<div>{{text}}</div><div>{{text}}</div>',
      '<!DOCTYPE html><div>{{text}}</div>','<cutlane-text-theme version="2"><![CDATA[<div>{{text}}</div>]]></cutlane-text-theme>',
    ]) assert.throws(()=>parseTextTheme(value),value);
    const input='<img src="file:///tmp/not-a-file"> & {{text}}';
    assert.equal(compileTextTheme(parseTextTheme("<div>{{text}}</div>"),input).text,input);
    assert.throws(()=>parseTextTheme(" ".repeat(17000)+TEXT_THEME_EXAMPLE),/16 KiB/);
  });
} finally { await vite.close(); }
