// Draw directly onto a canvas so PDF export never depends on an off-screen
// element being captured by the browser.
function renderPoemPages(){
    const width=794, height=1123, scale=2;
    const left=91, right=width-left, top=200, bottom=995;
    const title=document.querySelector("#pdfContent h2").textContent
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,"").trim();
    const signature=document.querySelector(".signature").textContent
        .replace(/[^\p{L}\p{N}\p{P}\s]/gu,"").trim();
    const stanzas=[];
    let lines=[];
    for(const raw of poemLines){
        const line=raw.replace(/[\u200b\u200e\u200f]/g,"").trim();
        if(line)lines.push(line);
        else if(lines.length){stanzas.push(lines);lines=[];}
    }
    if(lines.length)stanzas.push(lines);
    if(!stanzas.length)throw new Error("Poem has no text");

    const measure=document.createElement("canvas").getContext("2d");
    const font='18px Georgia, "Times New Roman", serif';
    measure.font=font;
    function wrap(line){
        if(measure.measureText(line).width<=right-left)return [line];
        const result=[];
        let current="";
        for(const word of line.split(/\s+/)){
            const next=current ? current+" "+word : word;
            if(current && measure.measureText(next).width>right-left){
                result.push(current);current=word;
            }else current=next;
        }
        if(current)result.push(current);
        return result;
    }
    const blocks=stanzas.map(stanza=>stanza.flatMap(wrap));
    const blockSize=block=>block.length*28+17;
    let remainingHeight=blocks.reduce((sum,block)=>sum+blockSize(block),0);
    let remainingPages=Math.ceil(remainingHeight/(bottom-top));
    const pages=[[]];
    let y=top;
    for(const wrapped of blocks){
        const blockHeight=blockSize(wrapped);
        const used=y-top;
        const target=remainingHeight/remainingPages;
        const shouldBalance=remainingPages>1 &&
            Math.abs(used-target)<Math.abs(used+blockHeight-target) &&
            remainingHeight-used<=(remainingPages-1)*(bottom-top);
        if(pages[pages.length-1].length && (y+blockHeight>bottom || shouldBalance)){
            remainingHeight-=used;
            remainingPages=Math.max(1,remainingPages-1);
            pages.push([]);y=top;
        }
        for(const line of wrapped){
            if(y+28>bottom){pages.push([]);y=top;}
            pages[pages.length-1].push({text:line,y});
            y+=28;
        }
        y+=17;
    }
    function snowflake(ctx,x,y,r){
        ctx.save();
        ctx.translate(x,y);
        ctx.lineWidth=1.5;
        ctx.strokeStyle="#b58b50";
        for(let i=0;i<6;i++){
            ctx.save();
            ctx.rotate(i*Math.PI/3);
            ctx.beginPath();
            ctx.moveTo(0,0);ctx.lineTo(0,-r);
            ctx.moveTo(-r*.26,-r*.62);ctx.lineTo(0,-r*.38);
            ctx.lineTo(r*.26,-r*.62);ctx.stroke();
            ctx.restore();
        }
        ctx.restore();
    }
    return pages.map((entries,index)=>{
        const canvas=document.createElement("canvas");
        canvas.width=width*scale;canvas.height=height*scale;
        const ctx=canvas.getContext("2d");
        if(!ctx)throw new Error("Canvas unavailable");
        ctx.scale(scale,scale);
        const paper=ctx.createLinearGradient(0,0,width,height);
        paper.addColorStop(0,"#fffaf0");paper.addColorStop(1,"#f3e4c8");
        ctx.fillStyle=paper;ctx.fillRect(0,0,width,height);
        ctx.strokeStyle="#ad8248";ctx.lineWidth=2;
        ctx.strokeRect(29,29,width-58,height-58);
        ctx.strokeStyle="#d4b77c";ctx.lineWidth=1;
        ctx.strokeRect(36,36,width-72,height-72);
        for(const x of [53,width-53]){
            for(const cornerY of [53,height-53])snowflake(ctx,x,cornerY,12);
        }
        ctx.textAlign="center";
        ctx.fillStyle="#8b6639";ctx.font="14px Georgia, serif";
        ctx.fillText("С НОВЫМ ГОДОМ",width/2,77);
        ctx.fillStyle="#8e3438";ctx.font="32px Georgia, serif";
        ctx.fillText(title,width/2,123,right-left);
        ctx.strokeStyle="#b58b50";ctx.beginPath();
        ctx.moveTo(width/2-65,151);ctx.lineTo(width/2+65,151);ctx.stroke();
        ctx.textAlign="left";ctx.font=font;ctx.fillStyle="#493529";
        for(const entry of entries)ctx.fillText(entry.text,left,entry.y);
        ctx.textAlign="center";ctx.fillStyle="#8b6639";
        if(index===pages.length-1){
            ctx.font="italic 16px Georgia, serif";
            ctx.fillText(signature,width/2,1032,right-left);
        }
        ctx.font="13px Georgia, serif";
        ctx.fillText((index+1)+" / "+pages.length,width/2,1065);
        return canvas;
    });
}

function printPoemCanvases(canvases){
    const host=document.createElement("div");
    host.className="pdf-canvas-print";
    host.append(...canvases);
    document.body.appendChild(host);
    const cleanup=()=>{host.remove();window.removeEventListener("afterprint",cleanup);};
    window.addEventListener("afterprint",cleanup);
    window.print();
}

async function downloadPoemPDF(){
    if(!unlocked)return;
    const button=document.getElementById("pdfButton");
    if(button.disabled)return;
    const originalText=button.textContent;
    button.disabled=true;
    button.textContent="Создаём PDF…";
    try{
        const canvases=renderPoemPages();
        try{
            if(typeof html2pdf!=="function")throw new Error("PDF library unavailable");
            const pdf=await html2pdf().set({
                margin:0,
                image:{type:"jpeg",quality:.98},
                jsPDF:{unit:"mm",format:"a4",orientation:"portrait"}
            }).from(canvases[0],"canvas").toPdf().get("pdf");
            while(pdf.getNumberOfPages()>1)pdf.deletePage(pdf.getNumberOfPages());
            pdf.setPage(1);
            for(let i=0;i<canvases.length;i++){
                if(i)pdf.addPage("a4","portrait");
                pdf.addImage(canvases[i].toDataURL("image/jpeg",.98),"JPEG",0,0,210,297);
            }
            pdf.save("Новогоднее_поздравление.pdf");
        }catch(error){
            console.error("PDF download failed; opening print dialog",error);
            printPoemCanvases(canvases);
        }
    }catch(error){
        console.error(error);
        alert("Не удалось подготовить PDF. Попробуй ещё раз.");
    }finally{
        button.disabled=false;
        button.textContent=originalText;
    }
}
