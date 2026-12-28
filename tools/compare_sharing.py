"""Compare sharing under both initial allocations. Standard library only."""
import csv
import json
from pathlib import Path
from statistics import mean, median
root = Path(__file__).resolve().parents[1] / "docs"
repo = root.parent
data = [json.loads((repo/'data'/f'{name}.js').read_text().split('=')[1].split(';')[0]) for name in ('sales','lunch')]


def simulate(row, caps, sharing):
    start = (int(row['fold']) - 1) * 28
    goals = [(sum(s[start:start+84])*5+42)//84 for s in data]
    inventory = goals[:]
    arriving = [0,0]
    later = [0,0]
    cost = volume = missed = 0
    for i in range(28):
        down = 4 <= i < 20
        need = []
        for j in (0,1):
            demand = (data[j][start+84+i]*(100+int(row['uplift']))+50)//100
            volume += demand
            inventory[j] += arriving[j]-demand
            lost = max(0,-inventory[j])
            inventory[j] += lost
            missed += lost
            cost += 220*lost+2*inventory[j]
            gap = goals[j]-inventory[j]-later[j] if i<27 else 0
            regular = min(gap,(130 if down else 240)*(3-j))
            need.append((regular,gap-regular if down else 0))
        for j in (0,1):
            normal, request = need[j]
            idle = max(0,caps[1-j]-need[1-j][1]) if sharing else 0
            express = min(request, caps[j]+idle)
            cost += 55*express + 10*max(0,express-caps[j])
            shipment = express+normal
            delayed = i+1 == int(row['delay'])
            arriving[j],later[j] = (later[j], shipment) if delayed else (shipment+later[j],0)
    return cost, 100*(1-missed/volume)


with (repo/'docs/joint.csv').open() as f:
    rows = list(csv.DictReader(f))
assert len(rows)==80
for r in rows:
    assert [r[k] for k in ('site','start','days','premium','budget')]==['Milan','5','16','55','400']
    caps = [int(r['a']), int(r['b'])]
    for name,pair,shared in [('realized',caps,False),('sharedCost',caps,True),('equal',[200,200],False)]:
        assert simulate(r,pair,shared)[0]==round(100*float(r[name]))
    cost,fill = simulate(r,[200,200],True)
    r['equalPlusSharing'] = cost/100
    r['equalPlusSharingFill'] = fill
with (root/'SupplyTwin-fair-comparison.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator='\n')
    w.writeheader()
    w.writerows(rows)
keys=['realized','equal','equalPlusSharing']
with (root/'SupplyTwin-sensitivity.csv').open('w',newline='') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['omitted_period','rows_used']+['saving_vs_'+k+'_eur' for k in keys])
    for skip in range(11):
        rs=[r for r in rows if int(r['fold'])!=skip]
        w.writerow([skip or 'none',len(rs)]+[round(mean([float(r[k])-float(r['sharedCost']) for r in rs]),2) for k in keys])
for ref in keys:
    v=[round(float(r[ref])-float(r['sharedCost']),2) for r in rows]
    print(ref, 'wins/ties/losses', sum(x>0 for x in v), v.count(0),sum(x<0 for x in v), 'mean',mean(v),'median',median(v))
print('Fill delta in pp', mean(float(r['sharedFill'])-float(r['equalPlusSharingFill']) for r in rows))
