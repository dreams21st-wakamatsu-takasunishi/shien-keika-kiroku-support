import type {SectionFieldAnswer,SupportRecord} from '../types';
import {EXPRESSION_SCALE_OPTIONS,PREPARATION_SCALE_OPTIONS,RESPONSE_SCALE_OPTIONS,HOMEWORK_ATTITUDE_SCALE_OPTIONS,STUDY_FOCUS_SCALE_OPTIONS,TRANSITION_SCALE_OPTIONS,FATIGUE_RATING_OPTIONS} from '../data/weekdayTemplate';
import {FATIGUE_SCALE_OPTIONS} from './templateNormalizer';
import {HOMEWORK_ACADEMIC_SUBJECTS} from './homeworkField';
import {readLessonEvidence} from '../learning/recordImport';
import {lessonEventFact,lessonCategories} from '../learning/lessonSummary';

type Paragraph='arrival'|'activity'|'study'|'notes';
type ShareFact='slightFatigue'|'preparedWithPrompt'|'ordinaryReply'|'shortFocusWithPrompts'|'homeworkCompleted';
type ShareConnection={fact:ShareFact;segment:string};
export interface ParentShareCandidate {id:string;label:string;text:string;selected:boolean;manual:boolean;paragraph?:Paragraph;connection?:ShareConnection}
export interface ParentShareProposal {candidates:ParentShareCandidate[];warnings:string[];sourceKey:string}
const strip=(v:string)=>v.replace(/^[1-5]\s*[:：]\s*/,'').trim();
const knownOption=(value:string,options:readonly string[])=>{
 const v=value?.trim();
 return options.find(option=>option===v||strip(option)===v);
};
// Match the recorded phrase, not just its score. This also supports an older
// record without the score prefix and never reinterprets free-form answers.
const wording:Record<string,string>={
 'うつむきや暗い表情が強く見られた':'うつむく様子や、沈んだ表情が目立ちました。',
 '表情が硬く、やや暗い様子だった':'表情が硬く、少し沈んだご様子でした。',
 '普段通りで、大きな変化は見られなかった':'普段と変わらないご様子で、表情に大きな変化は見られませんでした。',
 '口元がやわらかく、穏やかな表情だった':'口元がやわらかく、穏やかな表情が見られました。',
 '笑顔が見られ、明るい表情だった':'来所時には笑顔が見られ、明るい表情でした。',
 '非常に強い疲労感が見られた':'とてもお疲れの様子が見られました。',
 '強い疲れや休息を求める様子が見られた':'強い疲れや、休息を求める様子が見られました。',
 '疲れた様子が見られた':'疲れた様子が見られました。',
 '少し疲れた様子が見られた':'本日は少し疲れたご様子が見られました。',
 '疲労感は見られなかった':'来所時には、特に疲れた様子は見られませんでした。',
 '準備を行うことができなかった':'来所後の準備は難しく、進めることができませんでした。',
 '繰り返しの声掛けや手順の提示で一部行えた':'来所後の準備は、繰り返しのお声掛けや手順の提示を受けながら、一部を進めることができました。',
 '指導員の声掛けで行えた':'来所後の準備は、指導員のお声掛けを受けながら進めることができておりました。',
 '少し確認を受けながら、ほぼ自分で行えた':'来所後の準備は、指導員の確認を受けながらも、ほとんどをご自身で進めることができました。',
 '必要な準備に気づき、自分で行えた':'来所後に必要な準備に気づき、ご自身で進めることができました。',
 '声掛けに反応が見られなかった':'指導員からのお声掛けに、反応は見られませんでした。',
 '反応はあったが、返事が小さい・遅れる様子だった':'指導員からのお声掛けには反応が見られました。お返事の声が小さめだったり、返事までに少し時間がかかったりする様子も見られました。',
 '声掛けに返事ができた':'お声掛けにお返事するご様子も見られました。',
 '目を合わせ、返事ができた':'お声掛けの際には、目を合わせてお返事ができました。',
 '目を合わせ、はっきりと返事ができた':'お声掛けの際には、目を合わせてはっきりとお返事ができました。',
 '宿題に取り組むことができなかった':'学校の宿題には取り組むことができませんでした。',
 '継続した支援を受けながら一部取り組めた':'学校の宿題は、指導員の支援を受けながら、一部に取り組むことができました。',
 '分からないところを自ら聞いて取り組めた':'学校の宿題では、分からないところをご自身から質問して取り組むことができました。',
 '一部確認しながら、ほぼ自力で済ませられた':'学校の宿題は、一部を確認しながら、ほとんどをご自身で進めることができました。',
 '自力で宿題を済ませられた':'学校の宿題は、ご自身で終えることができました。',
 '学習に注意を向けることが難しかった':'学習時間には、課題に気持ちを向けることが難しいご様子でした。',
 '繰り返しの声掛けで短い時間集中できた':'学習時間には、何度かお声掛けをする中で、短い時間ながらも集中して取り組むことができました。',
 '気がそれても声掛けで学習に戻れた':'学習中に気がそれることもありましたが、お声掛けで課題に戻ることができました。',
 '時々気がそれたが、自分で学習に戻れた':'学習中に時折気がそれることもありましたが、ご自身で課題に戻ることができました。',
 '取り組みの間、集中を保てた':'学習時間には、課題に集中して取り組むご様子が見られました。',
 '自由時間から切り替えることができなかった':'自由時間から次の活動に移ることが難しく、切り替えには至りませんでした。',
 '繰り返しの声掛け後に時間をかけて切り替えられた':'自由時間から次の活動への切り替えには時間を要しましたが、繰り返しのお声掛けを受け、次の活動に移ることができておりました。',
 '指導員からの声掛けで切り替えられた':'指導員のお声掛けで、次の活動に切り替えることができました。',
 'わずかな合図でタイマーに気づき、切り替えられた':'少しの合図でタイマーに気づき、次の活動に切り替えることができました。',
 '自分でタイマーに気づき、切り替えられた':'活動の切り替えでは、ご自身でタイマーに気づき、次の活動に移ることができました。',
};
const rewrite=(value:string,options:readonly string[])=>{
 const option=knownOption(value,options);
 return option ? wording[strip(option)] || '' : '';
};
const scales = [
 [/^preparation$/,PREPARATION_SCALE_OPTIONS,'準備','arrival'],[/^response_to_prompt$/,RESPONSE_SCALE_OPTIONS,'声掛けへの反応','arrival'],
 [/_study_attitude$/,HOMEWORK_ATTITUDE_SCALE_OPTIONS,'宿題への取り組み','study'],[/_study_attitude$/,STUDY_FOCUS_SCALE_OPTIONS,'学習中の集中','study'],[/_pc_transition$/,TRANSITION_SCALE_OPTIONS,'活動の切り替え','activity'],
] as const;
type AddCandidate=(id:string,label:string,text:string,paragraph:Paragraph,selected?:boolean,manual?:boolean,connection?:ShareConnection)=>void;
const safeShort=(v:string)=>v.trim().length<=160&&!/[\r\n]|https?:|@/.test(v);
const naturalList=(values:string[])=>values.length<=1?values.join(''):values.slice(0,-1).join('、')+'と'+values.at(-1);
export function parentShareSourceKey(record:SupportRecord){return JSON.stringify([record.id,record.childId,record.date,record.version||1,record.updatedAt,record.attendance,record.expressions,record.sectionAnswers]);}
export function buildParentShareProposal(record:SupportRecord):ParentShareProposal{
 const candidates:ParentShareCandidate[]=[],warnings:string[]=[];
 const add:AddCandidate=(id,label,text,paragraph,selected=true,manual=false,connection)=>{if(text&&!candidates.some(c=>c.text===text))candidates.push({id,label,text,selected,manual,paragraph,...(connection?{connection}:{})});};
 if(!record.attendance||record.attendance.includes('欠席'))return {candidates:[],warnings:['出席・利用実績を確認してください。欠席や未入力の記録から活動した文章は生成しません。'],sourceKey:parentShareSourceKey(record)};
 const freeTexts:string[]=[];
 const expression=rewrite(record.expressions?.[0]||'',EXPRESSION_SCALE_OPTIONS);
 if(expression)add('expression','表情',expression,'arrival');
 else if(record.expressions?.includes('笑顔'))add('expression','表情','来所時には笑顔が見られました。','arrival');
 else if(record.expressions?.includes('落ち着いている'))add('expression','表情','来所時には落ち着いた様子が見られました。','arrival');
 for(const [id,section] of Object.entries(record.sectionAnswers||{})){
  if(id==='__record_modules')continue;
  for(const text of [section.detailText,section.abcAnalysis?.inputMode==='free'?section.abcAnalysis.freeText:section.abcAnalysis?.summary])if(text?.trim())freeTexts.push(text.trim());
  const answers=section.answers||{};
  for(const [key,a] of Object.entries(answers)){
   if(a.note?.trim())freeTexts.push(a.note.trim());
   if(key==='medication'){
    if(a.value&&!['対象なし','なし','服薬なし','該当なし'].includes(a.value.trim()))warnings.push('服薬情報があります。保護者に連絡すべき内容を別途確認してください。');
    continue;
   }
   if(key==='fatigue'){
    const old=FATIGUE_SCALE_OPTIONS.findIndex(option=>option===a.value||strip(option)===a.value?.trim());
    const current=knownOption(a.value,FATIGUE_RATING_OPTIONS);
    const text=old===1?'強い疲れが見られました。':rewrite(old>=0?FATIGUE_RATING_OPTIONS[old]:a.value,FATIGUE_RATING_OPTIONS);
    if(text)add(`${id}:${key}`,'体調・疲労',text,'arrival',true,false,
      old===3||current===FATIGUE_RATING_OPTIONS[3]?{fact:'slightFatigue',segment:id}:undefined);
    if((old>=0&&old<2)||/^[12]\s*[:：]/.test(current||a.value||''))warnings.push('強い疲労感の記録があります。体調の様子と連絡事項を必ず確認してください。');
   }
   for(const [pattern,options,label,paragraph] of scales){
    if(!pattern.test(key))continue;
    const option=knownOption(a.value,options);
    if(!option)continue;
    const phrase=strip(option);
    const connection:ShareConnection|undefined=phrase==='指導員の声掛けで行えた'?{fact:'preparedWithPrompt',segment:id}
      :phrase==='声掛けに返事ができた'?{fact:'ordinaryReply',segment:id}
      :phrase==='繰り返しの声掛けで短い時間集中できた'?{fact:'shortFocusWithPrompts',segment:JSON.stringify([id,key.replace(/_attitude$/,'')])}
      :undefined;
    add(`${id}:${key}`,label,wording[phrase],paragraph,true,false,connection);
   }
   if(/_study_homework$/.test(key)){
    if(a.nestedDetails?.schoolHomework){
     const result=a.nestedDetails.homeworkOutcome;
     if(a.nestedDetails.schoolHomework==='ある'){
      if(result==='すべて終わった')add(`${id}:${key}`,'宿題','学校の宿題はすべて終えることができました◎','study',true,false,
        {fact:'homeworkCompleted',segment:JSON.stringify([id,key.replace(/_homework$/,'')])});
      if(result==='残った')add(`${id}:${key}`,'宿題','学校の宿題は一部残っています。','study');
      if(result==='やっていない')add(`${id}:${key}`,'宿題','今回は学校の宿題には取り組みませんでした。','study');
     }
     continue;
    }
    const subjects=(a.homeworkDetails?.subjects||(a.value||'').split(/[、,（(]/)).filter(s=>(HOMEWORK_ACADEMIC_SUBJECTS as readonly string[]).includes(s));
    const attitude=answers[key.replace(/_homework$/,'_attitude')]?.value||'';
    if(subjects.length&&!/^\s*1\s*[:：]/.test(attitude)&&knownOption(attitude,HOMEWORK_ATTITUDE_SCALE_OPTIONS)!==HOMEWORK_ATTITUDE_SCALE_OPTIONS[0])add(`${id}:${key}`,'学習内容',`学習時間には、${naturalList([...new Set(subjects)])}の課題に取り組みました。`,'study');
   }
   if(/_pc_content$/.test(key))addPc(a,`${id}:${key}`,record,add,warnings);
   // Unstructured custom answers cannot safely be rewritten without staff review.
  }
  if(section.subTitleValue?.trim())freeTexts.push(section.subTitleValue.trim());
 }
 // A routine reply remains available for staff to include. Only the basic
 // reply is optional by default when a preparation prompt is already shared.
 const promptSegments=new Set(candidates.filter(c=>c.connection?.fact==='preparedWithPrompt').map(c=>c.connection!.segment));
 for(const candidate of candidates)if(candidate.connection?.fact==='ordinaryReply'&&promptSegments.has(candidate.connection.segment))candidate.selected=false;
 for(const text of [record.expressionNote,record.attendanceNote,record.snackNote])if(text?.trim())freeTexts.push(text.trim());
 if(freeTexts.length){warnings.push('特記・備考・自由記述は自動掲載しません。他児童や家庭事情を除き、必要な内容を確認して追加してください。');
  for(const [i,text] of [...new Set(freeTexts)].entries())add('manual:'+i,'特記・備考の掲載候補（要確認）',text,'notes',false,true);
 }
 const allText=freeTexts.join('\n');
 if(/けが|ケガ|怪我|事故|発熱|嘔吐|服薬|体調|強い疲|他害|自傷|出血|痛み/.test(allText))warnings.push('体調・安全に関する記載があります。必要な連絡が抜けていないか、元記録を必ず確認してください。');
 if(/空欄|未記入|未完了|終わっていない|済ませていない|できなかった/.test(allText)&&candidates.some(c=>!c.manual&&/終える|済ませ|完了|自分で|ご自身で|自力/.test(c.text)))warnings.push('選択項目と特記の間に食い違いの可能性があります。完了・自立の表現を確認してください。');
 if(!candidates.some(c=>!c.manual))warnings.push('自動文章化できる定型項目がありません。元記録を確認して共有文を入力してください。');
 return {candidates,warnings:[...new Set(warnings)],sourceKey:parentShareSourceKey(record)};
}
function addPc(a:SectionFieldAnswer,id:string,record:SupportRecord,add:AddCandidate,warnings:string[]){
 let evidence;try{evidence=readLessonEvidence(a.nestedDetails);}catch{warnings.push('Dレッスン実績を確認できません。自動掲載せず、元の実績を確認してください。');return;}
 const valid=evidence.filter(e=>e.childId===record.childId&&(e.recordDate||e.date)===record.date);
 if(valid.length!==evidence.length)warnings.push('児童・日付の一致しない学習実績は共有文に含めていません。');
 const facts=valid.map(lessonEventFact),groups=new Map<string,typeof facts>();
 const categories=[...new Set(facts.map(f=>f.category).filter(c=>Object.hasOwn(lessonCategories,c)))].map(c=>lessonCategories[c as keyof typeof lessonCategories]);
 if(categories.length)add(id,'Dレッスンの取り組み',`パソコン学習では、${naturalList(categories)}に取り組まれました。`,'activity');
 for(const fact of facts){const k=JSON.stringify([fact.category,fact.title,fact.outcome]);groups.set(k,[...(groups.get(k)||[]),fact]);}
 let number=0;
 for(const rows of groups.values()){
  const f=rows[0];if(!safeShort(f.title)||!Object.hasOwn(lessonCategories,f.category))continue;
  const label=lessonCategories[f.category as keyof typeof lessonCategories];
  const result=f.outcome==='completed'?'課題を終えました':f.outcome==='partial'?'途中で終了しました':'完了状況は記録されていません';
  const values=rows.map(r=>f.category==='text'?r.characters:r.accuracy).filter((v):v is number=>v!==null);
  const metric=['keyboard','minigame','text'].includes(f.category)&&values.length?`結果は${f.category==='text'?'入力':'正確率'}${Math.min(...values)}${Math.min(...values)!==Math.max(...values)?`～${Math.max(...values)}`:''}${f.category==='text'?'文字':'％'}でした。`:'';
  add(`${id}:lesson:${number++}`,label,`${label}の「${f.title}」に取り組み、${result}。${metric}`,'activity',false,true);
 }
 if(!facts.length){const selections=a.nestedDetails?.selections;const known=Array.isArray(selections)?selections.filter(s=>['Dレッスン','文章入力模擬試験'].includes(s)):[];
  if(known.length)add(id,'パソコンの取り組み',`パソコン学習では、${naturalList([...new Set(known)])}に取り組まれました。`,'activity');
 }
}
const sentencePairs=[
 {first:'slightFatigue',second:'preparedWithPrompt',text:'本日は少し疲れたご様子が見られましたが、来所後の準備は、指導員のお声掛けを受けながら進めることができておりました。'},
 {first:'shortFocusWithPrompts',second:'homeworkCompleted',text:'学習時間には、何度かお声掛けをする中で、短い時間ながらも集中して取り組むことができ、学校の宿題もすべて終えることができました◎'},
] as const;
function writeParagraph(lines:ParentShareCandidate[]){
 const paired=new Map<number,string>(),used=new Set<number>();
 for(const rule of sentencePairs)for(const [i,line] of lines.entries()){
  if(used.has(i)||line.manual||line.connection?.fact!==rule.first)continue;
  const second=lines.findIndex((other,index)=>!used.has(index)&&!other.manual&&other.connection?.fact===rule.second&&other.connection.segment===line.connection!.segment);
  if(second<0)continue;
  paired.set(Math.min(i,second),rule.text);
  used.add(i);used.add(second);
 }
 // Only join explicitly related structured observations from the same
 // section/learning segment. Keep chosen free notes and other facts intact.
 const ordered=lines.flatMap((line,index)=>paired.has(index)?[paired.get(index)!]:used.has(index)?[]:[line.text]);
 const separateLines=lines.some(line=>line.manual);
 return ordered.map((text,index)=>(index&&(separateLines||ordered[index-1].endsWith('◎'))?'\n':'')+text).join('');
}
export function composeParentShare(candidates:ParentShareCandidate[],selected:Set<string>){
 const groups:Record<Paragraph,ParentShareCandidate[]>={arrival:[],activity:[],study:[],notes:[]};
 for(const candidate of candidates)if(selected.has(candidate.id)&&candidate.text.trim())groups[candidate.paragraph??'notes'].push(candidate);
 const paragraphs=Object.values(groups).filter(lines=>lines.length).map(writeParagraph);
 return paragraphs.length?[
  'お世話になっております🍀\n本日のご様子について、ご共有させていただきます。',
  ...paragraphs,
  '引き続き、ご本人のペースを大切にしながら、無理なく活動に取り組めるよう見守ってまいります🍀',
 ].join('\n\n'):'';
}
export const PARENT_SHARE_SIGNATURE_LIMIT=80;
const normalizeSignature=(signature:string)=>signature.trim().replace(/^(教室長|管理者|児発管|児童発達支援管理責任者|指導員|担当職員)\s*[:：]\s*(?=\S)/,'$1 ');
export function appendParentShareSignature(body:string,signature:string){
 const name=normalizeSignature(signature);
 if(!body.trim()||!name||signature.length>PARENT_SHARE_SIGNATURE_LIMIT||/[\r\n]/.test(signature)||normalizeSignature(body.trimEnd().split(/\r?\n/).at(-1)||'')===name)return body;
 return body.trimEnd()+'\n\n'+name;
}
