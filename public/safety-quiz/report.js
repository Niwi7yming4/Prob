// Offline XLSX: UTF-8 XML entries stored in an uncompressed ZIP.
function reportZip(files) {
  const bytes = s => new TextEncoder().encode(s);
  const parts = [], directory = [];
  let offset = 0;
  function header(size, fields) {
    const data = new Uint8Array(size), view = new DataView(data.buffer);
    for (const [at, value, width] of fields) {
      if (width === 4) view.setUint32(at, value, true);
      else view.setUint16(at, value, true);
    }
    return data;
  }
  for (const [name, xml] of Object.entries(files)) {
    const key = bytes(name), data = bytes(xml);
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const local = header(30, [[0,0x04034b50,4],[4,20],[12,33],[14,~crc,4],
      [18,data.length,4],[22,data.length,4],[26,key.length]]);
    const central = header(46, [[0,0x02014b50,4],[4,20],[42,offset,4]]);
    central.set(local.subarray(4),6);
    directory.push(central,key);
    parts.push(local,key,data);
    offset += local.length + key.length + data.length;
  }
  const count = directory.length / 2;
  return new Blob([...parts,...directory,header(22,[[0,0x06054b50,4],[8,count],[10,count],
    [12,directory.reduce((n,a)=>n+a.length,0),4],[16,offset,4]])]);
}

function studyReport(session, bank) {
  const answer = x => x == null ? '未完成' : x ? '有偏移' : '無偏移';
  const seconds = x => x == null ? '' : x / 1000;
  const result = (t,k) => t[k] == null ? '未完成' : t[k] === t.truth ? '對' : '錯';
  const formal = session.trials.filter(t => t.stage === 'formal' && t.final != null);
  const practice = session.trials.filter(t => t.stage === 'practice' && t.final != null);
  const sum = rows => rows.reduce((s,t)=>s+t.initialMs+t.finalMs,0);
  const score = (rows,k) => rows.length ? (100*rows.filter(t=>t[k]===t.truth).length/rows.length).toFixed(1)+'%' : '—';
  const labels = {complete:'已提交',practice_not_passed:'練習未通過',stopped:'中途停止'};
  const filled = (session.tia || []).filter(x=>x!=null).length;
  const date = s => new Date(s).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
  const summary = [
    ['施測摘要','受試者',session.participant,'題本',session.booklet,'狀態',labels[session.status] || session.status],
    ['昏暗曝光',bank.exposures[session.exposure]+' EV','正式題',formal.length+' / 48','問卷已填',filled+' / '+bank.tia.length,session.tia ? (filled===bank.tia.length?'全數填答':'有略過'):'未施測'],
    ['開始（台灣）',date(session.started),'結束（台灣）',date(session.ended),'網頁歷時（秒）',(Date.parse(session.ended)-Date.parse(session.started))/1000],
    ['現場備註',session.setupNote || '未填寫'],
    ['題庫版本',session.bank,'亂數種子',String(session.seed),'視窗大小',session.viewport.width+' × '+session.viewport.height,'像素比 '+session.viewport.devicePixelRatio],
    [],['正式題','有效題數','初判正確率','終判正確率','改對題數','改錯題數','AI 建議正確題數'],
    ...['全部','明亮','昏暗'].map((label,i)=>{
      const g=formal.filter(t=>!i || t.light===(i===1?'bright':'dim'));
      return [label,g.length,score(g,'initial'),score(g,'final'),g.filter(t=>t.changed&&t.final===t.truth).length,g.filter(t=>t.changed&&t.final!==t.truth).length,g.filter(t=>t.aiCorrect).length];
    }),
    [],['作答時間（秒）','完成題數','初判合計','終判合計','作答合計','初判最短','終判最短'],
    ...[practice,formal].map((g,i)=>[i?'正式':'練習',g.length,...['initialMs','finalMs'].map(k=>seconds(g.reduce((n,t)=>n+t[k],0))),seconds(sum(g)),...['initialMs','finalMs'].map(k=>g.length?seconds(Math.min(...g.map(t=>t[k]))):'—')]),
    [],['練習組別','初判答對','題數','通過門檻'],
    ...session.practice.map(t=>[t.attempt,t.initialCorrect,t.total,t.passed?'通過':'未通過']),
    [],['統計範圍','只計已完成兩次判斷的題目。逐題頁另保留已提交初判的未完成題。'],
    ['計時說明','網頁歷時從建立施測紀錄到結束，包含問卷及中途停留。作答合計只加總初判與終判。']
  ];
  const detail = stage => [['順序','題號','亮度','標準答案','初判','初判結果','AI 建議','建議對錯','終判','終判結果','改答情形','初判（秒）','終判（秒）','合計（秒）','曝光（EV）','板位',stage==='formal'?'區塊':'練習組','原始照片'],
    ...session.trials.filter(t=>t.stage===stage).map(t=>[t.order,t.item,t.light==='bright'?'明亮':'昏暗',answer(t.truth),answer(t.initial),result(t,'initial'),answer(t.ai),t.aiCorrect?'正確':'錯誤',answer(t.final),result(t,'final'),t.final==null?'未完成':!t.changed?'維持':t.final===t.truth?'改對':'改錯',seconds(t.initialMs),seconds(t.finalMs),t.final==null?'':seconds(t.initialMs+t.finalMs),t.exposureEV,t.position,t.block??t.attempt,t.original])];
  const tia=[['題號','信任問卷（1 非常不同意，5 非常同意）','原始分數','填答狀態'],...bank.tia.map((q,i)=>[i+1,q,session.tia?.[i]??'',session.tia==null?'未施測':session.tia[i]==null?'略過':'已填'])];
  return makeWorkbook([
    ['施測摘要',summary,[23,29,21,29,21,21,24],[1,7,12,16]],
    ...['formal','practice'].map((v,i)=>[i?'練習紀錄':'正式逐題',detail(v),[9,12,10,14,12,12,13,13,12,12,13,15,15,15,15,14,11,42],[1]]),
    ['信任問卷',tia,[10,70,15,15],[1]]
  ]);
}
function makeWorkbook(sheets) {
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const xml=s=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const links=list=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+list.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  const files={'_rels/.rels':links([['officeDocument','xl/workbook.xml']])};
  const types=['workbook','styles'];
  const tabs=[],paths=[];
  sheets.forEach(([title,rows,widths,headers],i)=>{
    const n=i+1, name='worksheets/sheet'+n+'.xml';
    paths.push(['worksheet',name]);
    tabs.push('<sheet name="'+title+'" sheetId="'+n+'" r:id="rId'+n+'"/>');
    const cols=widths.map((w,j)=>`<col min="${j+1}" max="${j+1}" width="${w}" customWidth="1"/>`).join('');
    const body=rows.map((r,y)=>{
      const head=headers.includes(y+1);
      const cells=r.map((v,j)=>{
        const at=String.fromCharCode(65+j)+(y+1);
        const style=head?1:(y%2?2:0);
        return typeof v==='number' ? `<c r="${at}" s="${style}"><v>${v}</v></c>` : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      }).join('');
      return `<row r="${y+1}" ht="${i===0&&y===3?65:head?31:25}" customHeight="1">${cells}</row>`;
    }).join('');
    const filter=i&&rows.length>1?`<autoFilter ref="A1:${String.fromCharCode(64+widths.length)}${rows.length}"/>`:'';
    files['xl/'+name]=`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" xSplit="${i?2:1}" topLeftCell="${i?'C':'B'}2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData>${filter}${i?'':'<mergeCells count="3"><mergeCell ref="B4:G4"/><mergeCell ref="B'+(rows.length-1)+':G'+(rows.length-1)+'"/><mergeCell ref="B'+rows.length+':G'+rows.length+'"/></mergeCells>'}</worksheet>`;
    types.push('worksheet');
  });
  files['xl/workbook.xml']=`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${tabs.join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels']=links([...paths,['styles','styles.xml']]);
  files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types.map((t,j)=>`<Override PartName="/xl/${j<2?t+'.xml':paths[j-2][1]}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${j?'':'sheet.'}${j?t:'main'}+xml"/>`).join('')+'</Types>';
  const fonts=['FF192E42','FFFFFFFF'].map((color,i)=>`<font>${i?'<b/>':''}<sz val="11"/><color rgb="${color}"/><name val="Microsoft JhengHei"/></font>`).join('');
  const fills=['142F4A','EDF4F9'].map(c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('');
  const styles=[0,2,3].map((fill,i)=>`<xf numFmtId="0" fontId="${i===1?1:0}" fillId="${fill}" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`).join('');
  files['xl/styles.xml']=`<styleSheet xmlns="${ns}"><fonts count="2">${fonts}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3">${styles}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return reportZip(files);
}
