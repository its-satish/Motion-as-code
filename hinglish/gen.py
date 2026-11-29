import json, urllib.request, wave, sys, os
URL="http://localhost:3900/v1/audio/speech"
NARR="female, moderate pitch"; ROHAN="male, low pitch"; PRIYA="female, high pitch"
# (speaker, instruct, text)
lines=[
("n",NARR,"शाम का वक़्त था। मुंबई की बारिश के बीच, रोहन चाय के स्टॉल पर अकेला बैठा था। [pause 400ms] उसका चेहरा उतरा हुआ था, क्योंकि आज उसके startup का demo fail हो गया था।"),
("r",ROHAN,"[sigh] सब ख़त्म हो गया यार... इतने महीनों की मेहनत... और एक ही मिनट में सब कुछ बेकार।"),
("n",NARR,"तभी प्रिया हँसती हुई वहाँ आई। उसकी आँखों में चमक थी।"),
("p",PRIYA,"रोहन! रोहन, guess what! [laughter] मुझे वो job मिल गई! मेरी dream company में! तुम believe कर सकते हो?!"),
("r",ROHAN,"Congratulations, प्रिया... सच में, मैं तुम्हारे लिए बहुत खुश हूँ। [pause 300ms] बस... आज मेरा mood थोड़ा ठीक नहीं है।"),
("n",NARR,"प्रिया ने उसका उदास चेहरा देखा, और उसकी मुस्कान थोड़ी नरम हो गई। वो उसके पास बैठ गई।"),
("p",PRIYA,"अरे... क्या हुआ? तुम तो हमेशा कहते हो ना, failure is just a free lesson। एक demo fail हुआ है, तुम्हारा सपना नहीं!"),
("r",ROHAN,"हाँ, but अब investors क्या सोचेंगे? मुझे बहुत डर लग रहा है, प्रिया..."),
("p",PRIYA,"डर तो सबको लगता है। लेकिन मैं तुम्हारे साथ हूँ। [pause 300ms] चलो, कल सुबह से हम दोनों मिलकर fix करेंगे। Deal?"),
("n",NARR,"रोहन ने उस दिन पहली बार मुस्कुराकर सिर हिलाया। बारिश अब भी हो रही थी, पर चाय अचानक बहुत मीठी लगने लगी।"),
("r",ROHAN,"[laughter] Deal! और चाय के पैसे तुम दोगी, job वाली मैडम!"),
]
os.makedirs("parts",exist_ok=True)
files=[]
for i,(s,ins,t) in enumerate(lines):
    body=json.dumps({"model":"omnivoice","input":t,"voice":"default","instruct":ins,"response_format":"wav","seed":{"n":11,"r":22,"p":33}[s],"language":"hi"}).encode()
    req=urllib.request.Request(URL,body,{"Content-Type":"application/json"})
    try:
        d=urllib.request.urlopen(req,timeout=600).read()
    except urllib.error.HTTPError as e:
        print(i,e.code,e.read()[:400]); sys.exit(1)
    f=f"parts/{i:02d}.wav"; open(f,"wb").write(d); files.append(f); print(i,s,len(d),flush=True)
out=wave.open("story.wav","wb"); first=True
for f in files:
    w=wave.open(f)
    if first: out.setparams(w.getparams()); sr=w.getframerate(); first=False
    out.writeframes(w.readframes(w.getnframes())); out.writeframes(b"\0\0"*int(sr*0.5)); w.close()
out.close(); print("done")
