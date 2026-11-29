import json, urllib.request, wave, sys, os, array, audioop
URL="http://localhost:3900/v1/audio/speech"
NARR="female, low pitch"; ROHAN="male, low pitch"; PRIYA="female, moderate pitch"
SEED0={"n":11,"r":22,"p":33}
lines=[
("n",NARR,"शाम का वक़्त था। मुंबई की बारिश के बीच, रोहन चाय के स्टॉल पर अकेला बैठा था। [pause 400ms] उसका चेहरा उतरा हुआ था, क्योंकि आज उसके startup का demo fail हो गया था।"),
("r",ROHAN,"[sigh] सब ख़त्म हो गया यार... इतने महीनों की मेहनत, और एक ही मिनट में सब कुछ बेकार।"),
("n",NARR,"तभी प्रिया मुस्कुराती हुई वहाँ आई। उसकी आँखों में चमक थी।"),
("p",PRIYA,"रोहन! सुनो ना, मुझे वो job मिल गई है... मेरी dream company में। मैं ना, अभी तक believe नहीं कर पा रही हूँ।"),
("r",ROHAN,"Congratulations, प्रिया। सच में, मैं तुम्हारे लिए खुश हूँ। [pause 300ms] बस, आज मेरा mood थोड़ा ठीक नहीं है।"),
("n",NARR,"प्रिया ने उसका उदास चेहरा देखा, और उसकी मुस्कान थोड़ी नरम हो गई। वो उसके पास बैठ गई।"),
("p",PRIYA,"अरे, क्या हुआ तुम्हें? तुम ही तो कहते थे ना, failure is just a free lesson। एक demo fail हुआ है, तुम्हारा सपना नहीं।"),
("r",ROHAN,"हाँ, but अब investors क्या सोचेंगे? मुझे डर लग रहा है, प्रिया।"),
("p",PRIYA,"डर तो सबको लगता है, रोहन। लेकिन मैं हूँ ना तुम्हारे साथ। [pause 300ms] कल सुबह से हम दोनों मिलकर सब fix करेंगे... Deal?"),
("n",NARR,"रोहन ने उस दिन पहली बार मुस्कुराकर सिर हिलाया। बारिश अब भी हो रही थी, पर चाय अचानक बहुत मीठी लगने लगी।"),
("r",ROHAN,"Deal। और चाय के पैसे तुम दोगी, job वाली मैडम।"),
]
def read(d):
    open("tmp.wav","wb").write(d); w=wave.open("tmp.wav"); p=w.getparams(); fr=w.readframes(w.getnframes()); w.close(); return p,fr
def score(fr,sr):
    a=array.array("h",fr); n=len(a)
    clip=sum(1 for x in a if abs(x)>=32000)/n
    # click metric: biggest sample jump relative to local rms
    mx=max(abs(a[i]-a[i-1]) for i in range(1,n))/32768
    # noisy start: rms of first 150ms vs overall
    k=int(sr*0.15); head=audioop.rms(fr[:2*k],2); tot=audioop.rms(fr,2) or 1
    return clip*50+mx+ (head/tot if head/tot>1.3 else 0)
os.makedirs("parts3",exist_ok=True); best=[]
for i,(s,ins,t) in enumerate(lines):
    cands=[]
    for k in range(3):
        body=json.dumps({"model":"omnivoice","input":t,"voice":"default","instruct":ins,"response_format":"wav","seed":SEED0[s]+100*k,"language":"hi","num_step":32,"speed":(0.9 if s=="n" else 1.0)}).encode()
        req=urllib.request.Request(URL,body,{"Content-Type":"application/json"})
        try: d=urllib.request.urlopen(req,timeout=900).read()
        except urllib.error.HTTPError as e: print(i,e.code,e.read()[:300]); sys.exit(1)
        p,fr=read(d); cands.append((score(fr,p.framerate),p,fr))
    cands.sort(key=lambda c:c[0]); print(i,s,[round(c[0],3) for c in cands],flush=True); best.append(cands[0])
sr=best[0][1].framerate
out=wave.open("story3.wav","wb"); out.setparams(best[0][1])
fade=int(sr*0.02)
for sc,p,fr in best:
    a=array.array("h",fr)
    # trim leading/trailing near-silence, then fade 20ms
    thr=300; st=0
    while st<len(a)-1 and abs(a[st])<thr: st+=1
    en=len(a)
    while en>st+1 and abs(a[en-1])<thr: en-=1
    st=max(0,st-int(sr*0.03)); en=min(len(a),en+int(sr*0.05)); a=a[st:en]
    for j in range(min(fade,len(a))): a[j]=int(a[j]*j/fade); a[len(a)-1-j]=int(a[len(a)-1-j]*j/fade)
    out.writeframes(a.tobytes()); out.writeframes(b"\0\0"*int(sr*0.45))
out.close(); print("done")
