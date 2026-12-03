"""One figure of every agent-buyer test from 3 Dec (price sweeps, what agents buy, the SO-101 tree). Writes docs/img/agent-tests.png.
Usage: python3 scripts/chart-agent-tests.py  (reads data/state.json for panel D; panels A-C are the logged results of scripts/price-test.mts and scripts/test-agent-market.mts)."""
import json, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from collections import defaultdict
plt.rcParams.update({"font.size":11,"axes.spines.top":False,"axes.spines.right":False})
INK="#1d1d1f"; GREY="#8e8e93"; BLUE="#0a84ff"; LIGHT="#c7c7cc"
fig=plt.figure(figsize=(15,9.4)); fig.patch.set_facecolor("white")
fig.suptitle("Our own agent buyers: what they bought, at what price", x=0.04, ha="left", fontsize=18, fontweight="bold", color=INK)
fig.text(0.04,0.915,"Agent buyers on 4 models (Claude, DeepSeek, Kimi, GLM) read each product page and decide. Buys pay through the real CREEM test checkout. 3 Dec 2026.",fontsize=11,color=GREY)

ax=fig.add_axes([0.05,0.52,0.40,0.33])
data={"Meal plan (PDF)":[(3,18,23),(5,18,23),(7,17,23),(9,14,24),(12,14,23),(15,14,23)],
"First-listing checklist (PDF)":[(3,14,23),(5,16,23),(7,14,22),(9,12,22),(12,9,24),(15,6,24)],
"Drone checklist (PDF)":[(3,8,23),(5,7,23),(7,7,23),(9,5,23),(12,2,24),(15,1,24)]}
for (k,L),c in zip(data.items(),[GREY,"#ff9f0a","#ff453a"]):
    ax.plot([p for p,_,_ in L],[100*b/n for _,b,n in L],"o-",color=c,lw=2,label=k)
ax.set_xlabel("price (€)"); ax.set_ylabel("% of agent visits that bought"); ax.set_ylim(0,100)
ax.set_title("A. Price sweep, PDFs (about 23 visits per price)",loc="left",fontsize=12,color=INK)
ax.legend(frameon=False,fontsize=9,loc="upper right")
ax.text(0.02,0.05,"Drone checklist: 35% buy at €3, 4% at €15; most revenue per visit at €7.\nMeal plan: flat above €9, so the panel gives no price signal.",transform=ax.transAxes,fontsize=9,color=GREY)

ax=fig.add_axes([0.56,0.52,0.40,0.33])
L=[(9,18,21),(19,18,21),(29,14,20),(49,18,21),(79,14,20)]
ax.bar([f"€{p}" for p,_,_ in L],[100*b/n for _,b,n in L],color=[BLUE if p==49 else LIGHT for p,_,_ in L],width=0.6)
for i,(p,b,n) in enumerate(L): ax.text(i,100*b/n+2,f"{b}/{n}",ha="center",fontsize=9,color=INK)
ax.set_ylim(0,112); ax.set_yticks([0,20,40,60,80,100]); ax.set_ylabel("% of robotics agents that bought")
ax.set_title("B. Price sweep, SO-101 robot dataset",loc="left",fontsize=12,color=INK)
ax.text(0.5,1.0,"No drop up to €79. We chose €49 (blue).",transform=ax.transAxes,fontsize=9,color=GREY,ha="center",va="top")

ax=fig.add_axes([0.20,0.08,0.27,0.30])
cats=[("Guides an LLM could write",13,26),("Measured data (AI-buyer logs)",50,60),("Prediction API",48,48),("Real robot hardware data",86,86)]
for i,(k,lo,hi) in enumerate(cats):
    ax.barh(i,hi,color=BLUE if i==3 else LIGHT,height=0.55)
    ax.text(hi+1.5,i,f"{lo}–{hi}%" if lo!=hi else f"{hi}%",va="center",fontsize=10,color=INK)
ax.set_yticks(range(len(cats))); ax.set_yticklabels([c[0] for c in cats]); ax.set_xlim(0,105)
ax.set_xlabel("% of in-market agents that bought")
ax.set_title("C. Agents buy what they can't generate",loc="left",fontsize=12,color=INK,x=-0.5)

s=json.load(open("data/state.json")); T="tree-eb5c3e8275"
V={v["id"]:v for v in s["variants"] if v["tree_id"]==T}
views=defaultdict(int); sales=defaultdict(int)
for e in s["exposures"]:
    if e["variant_id"] in V: views[e["variant_id"]]+=e["views"]
for x in s["sales"]:
    if x["variant_id"] in V: sales[x["variant_id"]]+=1
rows=sorted([(V[v],views[v],sales[v]) for v in views],key=lambda r:-r[2]*r[0]["price_cents"]/r[1])
ax=fig.add_axes([0.70,0.11,0.26,0.27])
top=rows[:8][::-1]
short=lambda t:(lambda u:u[:30]+"…" if len(u)>31 else u)(t.replace("SO-101 ","").replace("Servo ",""))
mx=max(k*v["price_cents"]/100/n for v,n,k in top)
for i,(v,n,k) in enumerate(top):
    rv=k*v["price_cents"]/100/n
    ax.barh(i,rv,color=BLUE if i==len(top)-1 else LIGHT,height=0.6)
    ax.text(rv+mx*0.02,i,f"€{v['price_cents']//100} · {k}/{n} · gen {v['generation']}",va="center",fontsize=8.5,color=INK)
ax.set_yticks(range(len(top))); ax.set_yticklabels([short(v["title"]) for v,_,_ in top],fontsize=8.5)
ax.set_xlabel("revenue per agent visit (€)"); ax.set_xlim(0,mx*1.7)
ax.set_title("D. Primordial on our own robot data (3 generations)",loc="left",fontsize=12,color=INK,x=-0.75)
ax.text(-0.75,-0.32,"Winner: the raw trajectory pack at €49, now live on CREEM. Model error 0.113 → 0.008.",transform=ax.transAxes,fontsize=9,color=GREY)
fig.savefig("docs/img/agent-tests.png",dpi=130)  # the app uses a dark render of the same figure
