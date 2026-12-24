import type {MaomaoxiezuoApi} from "@maomaoxiezuo/contracts/renderer";
import {readLongDocumentFullContent} from "../../utils/longWorldbuildingSync";
import {chapterOrder} from "../../composables/continuityStateConfirmation";
import {createScopedTranslator} from "../../i18n";
const t=createScopedTranslator("extras.longBookDecomposition");
/** Read only saved body files, never live editor drafts, character notes or author instructions. */
export async function readAdaptationBook(api:Pick<MaomaoxiezuoApi,"catalog"|"long">,book:{id:string;kind:"short"|"long"},closed:()=>boolean){
 const chunks:string[]=[];
 const check=()=>{if(closed())throw new Error(t("importFailed"));};
 function append(title:string,body:string){if(body.trim())chunks.push(`第${chunks.length+1}章 ${title}\n${body}`);}
 if(book.kind==="short"){
 const saved=(await api.catalog.index()).books.find(b=>b.id===book.id&&b.bookType==="short");if(!saved)throw new Error(t("importFailed"));
 for(const section of saved.draft.sections){check();const page=await api.catalog.readDocument({projectId:book.id,target:"document",documentId:section.body.id});
 if(page.projectRevision!==saved.projectRevision||page.projectId!==book.id)throw new Error(t("importFailed"));append(section.title,page.content);}
 }else{
 const bookId=book.id;const {workspaceIndex:index}=await api.long.getWorkspaceIndex({bookId});
 const chapters=new Map(index.chapters.map(c=>[c.chapterCardId,c]));const titles=new Map(index.plot.chapterCards.map(c=>[c.id,c.title]));
 for(const id of chapterOrder(index)){check();const entry=chapters.get(id);if(!entry||entry.bodyStatus==="empty")continue;
 append(titles.get(id)??id,await readLongDocumentFullContent(req=>api.long.readDocument(req),bookId,entry.body.id));}
 if((await api.long.getWorkspaceIndex({bookId})).workspaceIndex.updatedAt!==index.updatedAt)throw new Error(t("importFailed"));
 }
 if(!chunks.length)throw new Error(t("importFailed"));return chunks.join("\n\n");
}
