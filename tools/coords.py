# Station positions on the map, in its 1932 x 1932 display space (the PDF crop of tools/map_tiles.py).
# MRT positions were checked against the station circles drawn in data/map/theskytrain_map.pdf.
# usage: python -X utf8 tools/coords.py [overlay]  -> app/js/coords.js (+ tools/out/overlay_*.png to eyeball them)
import json, os, sys
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
C={}
def put(prefix,pts,start=1,fmt='%s%d'):
    for i,p in enumerate(pts): C[fmt%(prefix,start+i)]=p
# BTS Sukhumvit (N24..N1 skip N6 not open), CEN, E1..E23
for k,p in dict(N24=(1257,97),N23=(1195,97),N22=(1120,134),N21=(1087,166),N20=(1058,197),N19=(1028,229),N18=(997,259),N17=(960,310),
  N16=(960,359),N15=(960,406),N14=(960,453),N13=(960,495),N12=(960,545),N11=(960,590),N10=(960,640),N9=(960,697),N8=(960,751),N7=(960,791),
  N5=(960,863),N4=(960,897),N3=(960,934),N2=(960,975),N1=(960,1048),CEN=(973,1116),
  E1=(1032,1116),E2=(1086,1116),E3=(1140,1116),E4=(1194,1116),E5=(1244,1116),E6=(1288,1143),E7=(1319,1175),E8=(1352,1207),E9=(1384,1238),E10=(1414,1270),
  E11=(1432,1309),E12=(1432,1356),E13=(1432,1404),E14=(1432,1451),E15=(1432,1498),E16=(1432,1546),E17=(1432,1590),E18=(1432,1634),E19=(1432,1680),
  E20=(1432,1723),E21=(1432,1768),E22=(1432,1814),E23=(1477,1858)).items(): C[k]=p
# Silom + Gold
for k,p in dict(W1=(902,1124),S1=(990,1170),S2=(990,1217),S3=(990,1282),S4=(982,1340),S5=(955,1368),S6=(929,1395),S7=(853,1420),S8=(766,1420),
  S9=(679,1420),S10=(591,1420),S11=(498,1376),S12=(429,1306),G1=(853,1394),G2=(826,1347),G3=(776,1318)).items(): C[k]=p
# Yellow
put('YL',[(1048,680),(1120,680),(1198,680),(1277,680),(1355,680),(1418,695),(1465,740),(1508,785),(1553,832),(1597,894),(1597,996),(1597,1048),(1597,1100),(1597,1152),(1597,1204),(1597,1256),(1597,1308),(1597,1360),(1597,1412),(1597,1464),(1551,1497),(1504,1497),(1457,1497)],1,'%s%02d')
# Pink
put('PK',[(524,500),(492,473),(460,441),(428,410),(416,370),(416,326),(465,309),(516,309),(566,309),(617,309),(668,309),(720,309),(771,309),(822,309),(903,309),(986,309),
  (1054,309),(1122,309),(1190,309),(1258,309),(1326,309),(1394,309),(1462,309),(1530,309),(1588,346),(1631,388),(1675,431),(1718,475),(1762,518),(1803,562)],1,'%s%02d')
C['PK14']=(852,309); C['MT01']=(597,228); C['MT02']=(597,167)
# MRT Blue (loop, BL01..BL38)
blue=[(520,1284),(520,1229),(519.8,1171.1),(520,1103),(519.8,1031.1),(519.8,958.3),(545.8,903.5),(583.8,865.5),(621.8,827.5),(690,800),(795,800),(899,800),(933,749),(985,697),(1031,697),(1096,721),(1131.3,756.6),(1167.8,793.1),(1194,860),(1194,912),
 (1193.9,974.8),(1194,1089),(1194,1170),(1153,1217),(1078.4,1216.3),(1018,1217),(907.5,1216.3),(835,1217),(763,1217),(690,1217),(636,1257),(580,1284),(477.1,1284.3),(410,1284),(360,1284),(317,1284),(272,1284),(228,1284)]
# note: list above is in map order from Tha Phra; map to real codes explicitly below
codes=['BL01','BL02','BL03','BL04','BL05','BL06','BL07','BL08','BL09','BL10','BL11','BL12','BL13','BL14','BL15','BL16','BL17','BL18','BL19','BL20','BL21','BL22','BL23','BL24','BL25','BL26','BL27','BL28','BL29','BL30','BL31','BL32','BL33','BL34','BL35','BL36','BL37','BL38']
for c,p in zip(codes,blue): C[c]=p
# Purple
for c,p in zip(['PP%02d'%i for i in range(1,17)],[(48,452),(48,488),(70,521),(127,521),(183,521),(240,521),(296,521),(352,521),(409,521),(466,521),(542,517),(631,588),(674,630),(689.7,679.8),(688,740),(690,800)]): C[c]=p
# SRT Red: Dark Red (RN) and Light Red (RW). The map draws Krung Thep Aphiwat as two markers (RN at x 824.1, RW at
# x 810); the station sits between them. Rama VI Bridge (574,752) and Bang Kruai (512,815) are not open.
for k,p in dict(RN10=(824.1,147.9),RN09=(824.1,188.1),RN08=(824.1,228.2),RN07=(824.1,268.3),RN06=(824,309),RN05=(824.1,425.7),RN04=(824.1,515.4),
  RN03=(824.1,605.2),RN02=(824.1,702.1),RN01=(817,799),RW02=(677.9,738.6),RW05=(351.8,947.5),RW06=(302.8,947.5)).items(): C[k]=p
# Airport Rail Link, A1 Suvarnabhumi .. A8 Phaya Thai
put('A',[(1834.1,1060.8),(1755.4,974.6),(1676.6,974.6),(1617,975),(1319.5,974.6),(1181,975),(1072.2,974.6),(985,975)])
# BRT, Sathorn .. Ratchaphruek
put('BRT',[(1018,1282),(1028.9,1321.6),(1028.9,1358.3),(1028.9,1395.0),(1028.9,1431.7),(1028.9,1468.3),(1063.4,1505.0),(1080.7,1541.7),
  (1053.2,1569.1),(1025.8,1596.6),(985.3,1585.6),(948.3,1548.6),(902.6,1502.4),(591.5,1449.9)],1,'%s%02d')
S=1932.0
if __name__=='__main__':
    st=json.loads(open(os.path.join(R,'app','js','data.js'),encoding='utf8').read().split('=',1)[1].strip().rstrip(';'))['stations']
    ids={s['id'] for s in st}
    print('stations',len(ids),'coords',len(C),'missing',sorted(ids-set(C)),'extra',sorted(set(C)-ids))
    open(os.path.join(R,'app','js','coords.js'),'w',encoding='utf8').write('window.COORDS='+json.dumps({k:[round(x/S,5),round(y/S,5)] for k,(x,y) in C.items() if k in ids},separators=(',',':'))+';')
    if len(sys.argv)>1:
        from PIL import ImageDraw
        from map_tiles import open_page, render
        im=render(open_page(),1,0,0,3864); f=im.width/S; out=os.path.join(R,'tools','out'); os.makedirs(out,exist_ok=True)
        d=ImageDraw.Draw(im)
        for k,(x,y) in C.items():
            r=16*f; d.ellipse([x*f-r,y*f-r,x*f+r,y*f+r],outline=(255,0,0),width=6); d.text((x*f+r,y*f-r),k,fill=(255,0,0))
        # crops
        boxes={'top':(700,0,1932,700),'left':(0,400,1100,1000),'mid':(300,600,1700,1500),'bot':(300,1050,1700,1932),'right':(1000,250,1932,1100)}
        for n,(a,b,c,e) in boxes.items():
            im.crop((int(a*f),int(b*f),int(c*f),int(e*f))).resize((1400,int(1400*(e-b)/(c-a)))).save(os.path.join(out,'overlay_%s.png'%n))
