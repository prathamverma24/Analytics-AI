"""Generate the reproducible synthetic Indian retail demonstration."""
import csv
import json
import random
import calendar
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).parent
rng = random.Random(371)
places = [('Delhi','Delhi','North'),('Mumbai','Maharashtra','West'),('Bengaluru','Karnataka','South'),('Hyderabad','Telangana','South'),('Pune','Maharashtra','West'),('Chennai','Tamil Nadu','South'),('Kolkata','West Bengal','East')]
products = [('Studio headphones','Electronics',3499),('Linen shirt','Apparel',1299),('Pour-over brewer','Home',799),('Running shoes','Sport',2799),('Travel journal','Stationery',399)]
rows = []
for m in range(24):
    year, month = 2024 + m//12, m%12+1
    count = 330 if m == 23 else 520 + (230 if month in [10,11] else 0)
    for _ in range(count):
        i = len(rows)+1
        city,state,region = rng.choices(places, weights=[20,23,18,12,10,9,8])[0]
        product,category,price = rng.choice(products)
        qty = 75 if i%1903 == 0 else rng.randint(1,4)
        discount = rng.choice([0,.05,.1,.15])
        revenue = round(price*qty*(1-discount),2)
        cost = round(price*qty*.62,2)
        rows.append([f'IF-{i:06}',f'C{rng.randint(1,2400):04}',f'{year}-{month:02}-{rng.randint(1,calendar.monthrange(year,month)[1]):02}',product,category,city,state,region,qty,price,discount,revenue,cost,round(revenue-cost,2),rng.choice(['UPI','Card','Cash']),rng.choice(['Delivered','Delivered','In transit']),None if i%17==0 else rng.randint(2,5)])
rows += rows[200:224]
with (ROOT/'synthetic-retail.csv').open('w',newline='',encoding='utf8') as out:
    writer = csv.writer(out)
    writer.writerow('Order ID,Customer ID,Order Date,Product Name,Product Category,City,State,Region,Quantity,Unit Price,Discount,Revenue,Cost,Profit,Payment Method,Delivery Status,Customer Rating'.split(','))
    writer.writerows(rows)
monthly = Counter()
for r in rows:
    monthly[r[2][:7]] += r[11]
(ROOT/'ground-truth.json').write_text(json.dumps(dict(rows=len(rows),duplicates=24,revenue=round(sum(monthly.values()),2),monthly=monthly),indent=2))
