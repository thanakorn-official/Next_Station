// Thai / English for the whole app (index.html and table.html). Loaded before ui.js.
//   LANG.get()    'th' | 'en'        LANG.set(l)    saves it, switches the page text, calls the listeners
//   LANG.on(fn)   fn(lang) on every switch (the map picture, station names and lists redraw themselves)
//   LANG.nm(st)   a station's name in the chosen language      LANG.alt(st)  its name in the other one
//   LANG.tr(text) Thai text -> English (the page text itself is swapped by the observer below)
// The app is written in Thai. In English a MutationObserver translates the text nodes and labels as the app draws them
// (the dictionary below, longest phrase first); in Thai nothing is observed, so Thai costs nothing.
(function(){
const KEY='nextstation-lang';
const TH=/[\u0E00-\u0E7F]/;
let lang='th';
try{lang=localStorage.getItem(KEY)||((navigator.language||'th').toLowerCase().startsWith('th')?'th':'en');}catch(e){}
if(lang!=='th'&&lang!=='en')lang='th';
document.documentElement.lang=lang;

// English names for the stations the map data has none for (MRT Blue and Purple lines)
const ENX={BL01:'Tha Phra',BL02:'Charan 13',BL03:'Fai Chai',BL04:'Bang Khun Non',BL05:'Bang Yi Khan',BL06:'Sirindhorn',BL07:'Bang Phlat',BL08:'Bang O',BL09:'Bang Pho',BL10:'Tao Poon',BL11:'Bang Sue',BL12:'Kamphaeng Phet',BL13:'Chatuchak Park',BL14:'Phahon Yothin',BL15:'Lat Phrao',BL16:'Ratchadaphisek',BL17:'Sutthisan',BL18:'Huai Khwang',BL19:'Thailand Cultural Centre',BL20:'Phra Ram 9',BL21:'Phetchaburi',BL22:'Sukhumvit',BL23:'Queen Sirikit National Convention Centre',BL24:'Khlong Toei',BL25:'Lumphini',BL26:'Silom',BL27:'Sam Yan',BL28:'Hua Lamphong',BL29:'Wat Mangkon',BL30:'Sam Yot',BL31:'Sanam Chai',BL32:'Itsaraphap',BL33:'Bang Phai',BL34:'Bang Wa',BL35:'Phetkasem 48',BL36:'Phasi Charoen',BL37:'Bang Khae',BL38:'Lak Song',
PP01:'Khlong Bang Phai',PP02:'Talad Bang Yai',PP03:'Sam Yaek Bang Yai',PP04:'Bang Phlu',PP05:'Bang Rak Yai',PP06:'Bang Rak Noi Tha It',PP07:'Sai Ma',PP08:'Phra Nang Klao Bridge',PP09:'Yaek Nonthaburi 1',PP10:'Bang Krasor',PP11:'Nonthaburi Civic Center',PP12:'Ministry of Public Health',PP13:'Yaek Tiwanon',PP14:'Wong Sawang',PP15:'Bang Son',PP16:'Tao Poon'};
const en=st=>st.en||ENX[st.id]||st.th;
const nm=st=>lang==='en'?en(st):st.th;
const alt=st=>lang==='en'?st.th:en(st);

// Thai phrase -> English. Longest phrase wins; a full stop at the end of a phrase marks the end of a sentence.
const DICT=[
['ม.ค.','Jan'],['ก.พ.','Feb'],['มี.ค.','Mar'],['เม.ย.','Apr'],['พ.ค.','May'],['มิ.ย.','Jun'],['ก.ค.','Jul'],['ส.ค.','Aug'],['ก.ย.','Sep'],['ต.ค.','Oct'],['พ.ย.','Nov'],['ธ.ค.','Dec'],
// lines
['สายสุขุมวิท','Sukhumvit Line'],['สายสีลม','Silom Line'],['สายสีทอง','Gold Line'],['สายสีเหลือง','Yellow Line'],['สายสีชมพู','Pink Line'],['สายสีน้ำเงิน','Blue Line'],['สายสีม่วง','Purple Line'],
['สายสีแดงเข้ม','Dark Red Line'],['สายสีแดงอ่อน','Light Red Line'],['สายสีแดง','Red Line'],['สายสีเขียวเข้ม (สีลม)','Dark Green Line (Silom)'],['สายสีเขียว (สุขุมวิท)','Green Line (Sukhumvit)'],['สายสีเขียว','Green Line'],
['แอร์พอร์ต เรล ลิงก์','Airport Rail Link'],['แอร์พอร์ตลิงก์','Airport Rail Link'],['แอร์พอร์ต','Airport'],['สาทร–ราชพฤกษ์','Sathorn–Ratchaphruek'],['สายม่วง','Purple Line'],['สายแดง','Red Line'],['สีเขียว','green'],['สีทอง','gold'],
['สายสีแดง / แอร์พอร์ต เรล ลิงก์','Red Line / Airport Rail Link'],['สายสีแดง · แอร์พอร์ต เรล ลิงก์','Red Line · Airport Rail Link'],['สายสีแดง, แอร์พอร์ต เรล ลิงก์ และ','Red Line, Airport Rail Link and'],
['สายสีแดง แอร์พอร์ตลิงก์ แตะ 2 สถานีรู้ราคาทันที พร้อมเส้นทางที่สั้นและถูกที่สุด','Red Line, Airport Rail Link. Tap 2 stations to see the fare at once, with the shortest and cheapest routes'],
['สายสีชมพู และสายสีเหลือง ส่วนสายสีเขียวและสีทองเริ่มรับ 1 ม.ค. 2570','Pink Line and Yellow Line; the Green and Gold lines start on 1 Jan 2027.'],
['สายสีแดงและม่วง (นร./นศ. 30)','Red and Purple Lines (students 30)'],['แดง + ม่วง · นร./นศ. 30 บาท','Red + Purple · students 30 baht'],
['รถไฟฟ้า 8 สาย · ไม่รวม','8 rail lines · not including'],['ร่วม 8 สาย','8 lines'],['รถไฟฟ้า','Rail'],
// the app
['แผนที่ค่าโดยสารรถไฟฟ้ากรุงเทพฯ แตะสถานีต้นทางและปลายทาง แล้วดูราคาตามบัตรที่คุณมี','Bangkok rail fare map. Tap a start and a destination station, then see the price for the cards you have'],
['แผนที่รถไฟฟ้ากรุงเทพ','Bangkok rail map'],['ค่าโดยสารรถไฟฟ้ากรุงเทพ','Bangkok rail fares'],['ค่ารถไฟฟ้ากรุงเทพ','Bangkok rail fares'],['ค่ารถไฟฟ้า','Rail fares'],['เช็กค่ารถไฟฟ้า','Check rail fares'],
['เลือกสถานีต้นทาง (ที่จะขึ้นรถ)','Choose the start station (where you board)'],['เลือกสถานีปลายทาง (ที่จะลง)','Choose the destination (where you get off)'],
['แตะสถานีที่จะขึ้นรถ','Tap the station you board at'],['แตะสถานีที่จะลง','Tap the station you get off at'],['แตะสถานีบนแผนที่','Tap a station on the map'],
['ต่อไปเลือกสถานีต้นทาง','Next, choose the start station'],['ต่อไปเลือกสถานีปลายทาง','Next, choose the destination'],['ยังไม่ได้เลือก','Not chosen'],
['ค้นหาชื่อ รหัส สี หรือสาย','Search by name, code, colour or line'],['ค้นหาชื่อสถานีแทน','Search by station name instead'],['ค้นหาสถานี','Search stations'],['ค้นหาในรายการสถานี','Search the station list'],
['ชื่อ รหัส สี หรือ','Name, code, colour or'],['ไม่พบสถานีที่ชื่อ “','No station named “'],['ลองพิมพ์ชื่อสั้นลง หรือพิมพ์รหัส เช่น','Try a shorter name, or type a code such as'],['ไม่พบ ลองพิมพ์ชื่อสั้นลง รหัส เช่น','Not found. Try a shorter name or a code such as'],['หรือสี เช่น แดง','or a colour such as red'],
['สถานีทั้งหมด','All stations'],['ชื่อและจำนวนสถานีของทุกสาย','Names and station counts of every line'],['รหัสสถานีที่เปิดให้บริการ แตะสายเพื่อดูชื่อ','station codes in service. Tap a line to see the names'],['สถานีใน','Stations on'],['สถานี','stations'],
['เส้นทางล่าสุด','Recent trips'],['ล้างต้นทางและปลายทาง','Clear start and destination'],['สลับต้นทางกับปลายทาง','Swap start and destination'],['ต้นทาง','Start'],['ปลายทาง','Destination'],['ล้างทั้งหมด','Clear all'],['ล้าง','Clear'],
['เอาหมุด','Remove the pin'],['ออก','out'],
['ซูมออก','Zoom out'],['ซูมเข้า','Zoom in'],['ดูทั้งเส้นทาง','Show whole route'],['ดูทั้งแผนที่','Show whole map'],['เมนู','Menu'],['ปิด','Close'],['เสร็จ','Done'],['เข้าใจแล้ว','Got it'],['ยกเลิก','Cancel'],['ลองอีกครั้ง','Try again'],
['กำลังโหลดแผนที่','Loading the map'],['โหลดแผนที่ไม่ได้ ตรวจสอบอินเทอร์เน็ต แล้วลองอีกครั้ง','The map did not load. Check your internet connection and try again'],
['ลากเพื่อเลื่อน หมุนล้อเมาส์เพื่อซูม','Drag to pan, scroll to zoom'],['ใช้สองนิ้วซูม ลากเพื่อเลื่อนแผนที่','Pinch to zoom, drag to pan the map'],['เลือกจุดหมายบนแผนที่','Pick a destination on the map'],
['ตรงนี้มีหลายสาย เลือกสายที่จะใช้','Several lines here. Choose the one to use'],['ขึ้นรถที่','Board at'],['ขึ้นที่','Board at'],['ลงที่','Get off at'],['เปลี่ยนสายที่','Change lines at'],['เดินเปลี่ยนสาย','Walk to change lines'],['เดินจาก','Walk from'],['เดินไป','Walk to'],['ตามทางเชื่อม','via the link'],
['สองสถานีนี้มีทางเดินเชื่อมถึงกัน ไม่ต้องนั่งรถไฟ','These two stations are linked by a walkway. No train needed.'],['ไม่ต้องเปลี่ยนสาย','No line change'],['เปลี่ยนสาย','Change lines'],['ไปทุกสถานี','to every station'],['ดูราคาจาก','See fares from'],
['ดูวิธีเดินทาง','See directions'],['วิธีเดินทาง','Directions'],['ซ่อนวิธีเดินทาง','Hide directions'],['แสดงการ์ด','Show cards'],['ย่อการ์ด','Hide cards'],['ย่อ','Collapse'],['แสดง','Show'],
['สั้นที่สุด','Shortest'],['ถูกที่สุด','Cheapest'],['ทางอื่น','Another way'],['เลือกเส้นทาง','Choose a route'],
['ค่าโดยสารแต่ละช่วง','Fare for each part'],['ค่าโดยสาร','Fare'],['รายละเอียดราคา','Price details'],['รายละเอียด','Details'],['ราคาทุกประเภท','Prices for all types'],['ราคาคิดอย่างไร','How the price is worked out'],['ที่มาของราคา','Where the prices come from'],
['จ่ายสูงสุด','Pay up to'],['จ่ายเต็ม','Full fare'],['จ่าย','Pay'],['ประมาณ','About'],['ถึง','to'],['นาที','min'],['บาทต่อเที่ยว','baht per trip'],['บาท / เที่ยว','baht / trip'],['บาทตลอดวัน','baht all day'],['บาท','baht'],['ต่อ 1 เที่ยว','per trip'],['เที่ยวเดียว','Single trip'],['ครั้ง','time'],['วัน','day'],
['เที่ยวนี้ลด','This trip saves'],['ไปกลับลด','Round trip saves'],['หลังใช้สิทธิ จากราคาเต็ม','after the offer, from the full price'],['ส่วนต่างคืน','Refund'],['ได้คืนจากสิทธิ','refunded from the offer'],['เงินส่วนต่างคืนเข้า','The difference is refunded to'],
['ข้อมูลราคายังเก็บไม่ครบ','Fare data is not complete yet'],['ยังไม่มีข้อมูลราคา','No fare data yet'],['ยังไม่มีราคาของคู่สถานีนี้','No price for this pair of stations yet'],['ยังไม่มีราคา','No price yet'],['ยังไม่มีข้อมูล','No data yet'],['คำนวณค่าโดยสารไม่สำเร็จ','Could not calculate the fare'],['เดินถึงกัน','Walkable'],['ไม่มีราคาคู่นี้','No price for this pair'],['ไม่มี','None'],
['ราคาปกติ','Regular price'],['ราคาคำนวณ','Calculated'],['ราคาบุคคลทั่วไป','Adult price'],['ดู','See'],['แตะ','Tap'],['เลือก','Choose'],['ชมพู','Pink'],['เหลือง','Yellow'],['เขียว','Green'],['น้ำเงิน','Blue'],['ม่วง','Purple'],['แดง','Red'],['ทอง','Gold'],['สาย','lines'],['ราคาบุคคลทั่วไป ใช้ได้กับ','Adult price, applies to'],['ราคานี้คือ','This price is'],['ราคารวม','Total price'],['ราคา','Price'],['รวม','Total'],['ระบบ','systems'],
['ไม่มีราคาคู่นี้ หรือให้ราคาที่ไม่ได้รวมค่าสายสีเหลือง ชมพู หรือทอง','This pair has no price, or the price given leaves out the Yellow, Pink or Gold Line.'],
['เส้นทางที่แสดงเป็นการประมาณ บางคู่สถานีผู้ให้บริการอาจคิดราคาจากเส้นทางอื่น','The route shown is an estimate. For some pairs of stations the operator may price another route.'],
['ราคาข้ามระบบคือราคาของแต่ละระบบบวกกัน ไม่ใช่ราคาที่ผู้ให้บริการประกาศ','A price across systems is each system’s price added together, not a price the operators announce.'],
['ผู้ให้บริการไม่ได้ประกาศราคารวมนี้เอง แอปบวกราคาของแต่ละระบบให้','The operators do not announce this total. The app adds up each system’s price.'],
['รวมกัน ต้องออกจากระบบหนึ่งแล้วจ่ายใหม่อีกระบบ ที่','together. You leave one system and pay again in the next, at'],['บวกราคาของแต่ละสาย เพราะเว็บ','adds each line’s price, because the website'],
['ทั้งสองเว็บไม่ได้แยกราคา','Neither website lists separate prices for'],['ราคาจากตารางค่าโดยสาร ซึ่งมีแต่ราคาปกติ จึงใช้กับผู้โดยสารทุกประเภท','Price from the fare table, which only has the regular price, so it applies to every passenger type.'],
['ราคาสายสีแดงและแอร์พอร์ต เรล ลิงก์มาจากตารางค่าโดยสาร ซึ่งมีแต่ราคาปกติ แอปจึงใช้ราคานี้กับผู้โดยสารทุกประเภท','Red Line and Airport Rail Link prices come from the fare table, which only has the regular price, so the app uses it for every passenger type.'],
['ราคา “บัตรโดยสาร” จากเว็บ','“Ticket” price from the website'],['ราคา “เติมเงิน” จากเว็บ','“Stored value” price from the website'],['ราคาจากหน้าคำนวณค่าโดยสารของ','Price from the fare calculator of'],['ราคาเด็กมีเฉพาะ','Child prices exist only for'],
['ราคาและเวลาเดินทาง: เว็บไซต์','Prices and travel time: website'],['ส่วนนี้แอปคำนวณเอง','The app works this part out itself'],['ส่วนลด','discount'],['ลด 10% ตามเว็บ','10% off, per the website'],['ลด 50%','50% off'],['จึงคิดราคา','so it is priced as'],['ไม่ได้','not'],
['ไม่ร่วมมาตรการ มาตรการไม่คิดค่าแรกเข้าซ้ำเมื่อเปลี่ยนสาย แต่ยังไม่มีตารางราคาประกาศ แอปจึงแสดงเพดาน 45 บาท ราคาจริงอาจต่ำกว่านี้','Not part of the measure. The measure waives the repeated entry fee when changing lines, but no fare table is published yet, so the app shows the 45 baht cap. The real price may be lower.'],
['จ่ายสูงสุด 45 บาท','Pay up to 45 baht'],['สูงสุด 40 บาท / วัน','Up to 40 baht / day'],['จ่าย 11 บาท','Pay 11 baht'],
// cards
['บัตรของฉัน:','My cards:'],['บัตรของฉัน','My cards'],['บัตรที่ร่วมสิทธิ','Cards in the offer'],['บัตรที่ได้รับอนุญาต','Allowed cards'],['บัตรที่เลือกไว้ใช้กับ','The cards you chose do not work with'],['ไม่ได้เลือกบัตรที่ใช้กับ','No card chosen that works with'],
['บัตรที่เลือกใช้กับเส้นทางนี้ไม่ได้','The cards you chose cannot be used on this route'],['บัตรที่เลือกใช้ไม่ได้','The card you chose cannot be used'],['ยังไม่มีบัตรที่ใช้ได้','No card that works yet'],['ยังไม่ได้เลือกบัตร','No card chosen'],
['ไม่ได้ กด “เปลี่ยนบัตร” เพื่อเลือกบัตรที่มี','cannot be used. Tap “Change card” to choose a card you have.'],['เปลี่ยนบัตร','Change card'],['เปลี่ยนเป็นสิทธิ','Switch to the offer'],['เปลี่ยน','Change'],['ตั้งค่าบัตร','Card settings'],
['การ์ดค่าโดยสาร','Fare card'],['บัตรแรบบิท','Rabbit card'],['บัตรเติมเงิน','Stored-value card'],['บัตรเครดิต / เดบิต','Credit / debit card'],['บัตรเครดิต/เดบิต','Credit/debit card'],['บัตรเครดิต/เดบิตคิดราคาบุคคลทั่วไปเท่านั้น','Credit/debit cards are charged the adult price only'],['เครดิต/เดบิต','Credit/debit'],['เดบิต','Debit'],['เครดิต','Credit'],
['แมงมุม','Mangmoom'],['เหรียญโดยสาร','Token'],['เหรียญ','Token'],['ตั๋วโดยสารเที่ยวเดียว','Single-journey ticket'],['ตั๋วเที่ยวเดียว','Single-journey ticket'],['ตั๋วสายสีแดง','Red Line ticket'],['ตั๋วร่วม 17-45 บาท','Common ticket 17–45 baht'],['ตั๋ว','Ticket'],['เงินสด','Cash'],['แตะจ่าย','Tap to pay'],['ซื้อที่สถานี','Buy at the station'],['ผูกบัตร','Link a card'],['บัตร','Card'],
['ทุกธนาคารไทย','Every Thai bank'],['จากธนาคารไทยหรือ','from a Thai bank or'],['กรุงศรี','Krungsri'],['กรุงไทย,','Krungthai,'],['กสิกร,','Kasikorn,'],
['ไม่มีราคาเด็กสำหรับบัตรแรบบิท','No child price for the Rabbit card'],['ไม่มีราคาเหรียญสำหรับนักเรียน','No token price for students'],['ไม่มีราคาเด็ก','No child price'],
['ตามประเภทผู้โดยสาร (สีบัตร: ส้ม บุคคลทั่วไป · เขียว นักเรียน · ม่วง ผู้สูงอายุ)','By passenger type (card colour: orange adult · green student · purple senior)'],['ตามประเภทผู้โดยสาร (','By passenger type ('],
['ทั่วไปไม่ร่วม · ใช้ได้เฉพาะ','Not in the offer · works only on'],['ที่ซื้อได้ที่สถานี ถ้ามีบัตร กด “เปลี่ยนบัตร” แล้วเลือกบัตรนั้น','that you can buy at the station. If you have the card, tap “Change card” and choose it'],
['ผู้โดยสาร','Passenger'],['บุคคลทั่วไป','Adult'],['ผู้ใหญ่','Adult'],['นักเรียน / นักศึกษา','Student'],['นักเรียน นักศึกษา','Students'],['นักศึกษา','Student'],['ผู้สูงอายุ','Senior'],['เด็ก','Child'],['ทั่วไป','Adult'],
['ใช้อยู่ · คืน','In use · refund'],['ใช้อยู่','In use'],['ใช้ไม่ได้','Not available'],['ใช้สิทธิ','Use the offer'],['ยกเลิกสิทธิ','Cancel the offer'],['เริ่มใช้สิทธิ','Start the offer'],['เลิกใช้บัตร','Stop using the card'],['ที่ประตู','At the gate'],['ที่ลงทะเบียนในเป๋าตัง','registered in Paotang'],
// the common fare offer
['โครงการค่าโดยสารร่วม','Common fare scheme'],['วิธีใช้ค่าโดยสารร่วม','How to use the common fare'],['ประชาสัมพันธ์: วิธีใช้ค่าโดยสารร่วม','Announcement: how to use the common fare'],['ประชาสัมพันธ์ มีข้อมูลใหม่ที่ยังไม่ได้อ่าน','Announcements: new information you have not read'],['ประชาสัมพันธ์','Announcements'],
['ค่าโดยสารร่วม 17–45 บาท และ 40 บาทตลอดวัน (นักเรียน นักศึกษา 30 บาท) ตามข่าวประกาศมาตรการปี 2570 รายละเอียดอาจเปลี่ยนตามประกาศจริง','Common fare 17–45 baht and 40 baht all day (students 30 baht), from the 2027 measure announcements. Details may change with the official announcement.'],
['ค่าโดยสารร่วมมี 2 แบบ ต้องเลือกแบบเดียว','The common fare has 2 options. Choose one'],['แบบที่ 1: 17–45 บาทต่อเที่ยว','Option 1: 17–45 baht per trip'],['แบบที่ 1 ค่าโดยสาร 17–45 บาทต่อเที่ยว ทุกสายยกเว้น','Option 1: fare of 17–45 baht per trip, every line except'],
['แบบที่ 2: ','Option 2: '],['แบบที่ 2:','Option 2:'],['แบบที่ 2 จ่าย 40 บาท (นักเรียน นักศึกษา 30 บาท) นั่งได้ทั้งวัน เฉพาะสายสีแดงและสายสีม่วง เลือกแบบตอนลงทะเบียนในแอปเป๋าตัง คนละ 1 แบบ 1 บัตร ใช้ได้ 1 ม.ค. – 31 ธ.ค. 2570 เฉพาะคนสัญชาติไทย','Option 2: pay 40 baht (students 30 baht) and ride all day, on the Red and Purple Lines only. Choose the option when you register in the Paotang app: 1 option per person, 1 card. Valid 1 Jan – 31 Dec 2027, Thai nationals only.'],
['นั่งสายสีแดงและสายสีม่วงกี่เที่ยวก็ได้ในวันเดียวกัน จ่ายรวมไม่เกิน','Ride the Red and Purple Lines as often as you like in one day, paying no more than'],['นั่งกี่เที่ยวก็ได้ใน 1 วัน','Ride as often as you like in 1 day'],['นั่ง','Ride'],
['บาทตลอดสาย นักเรียน นักศึกษา และผู้สูงอายุที่ใช้บัตร','baht per line for students and seniors who use a card'],['ราคา 15 บาทตลอดสาย นักเรียน นักศึกษา และผู้สูงอายุที่ใช้บัตร','Price 15 baht per line for students and seniors who use a card'],
['บาท ที่ประตูตัดเงินตามราคาปกติ แล้วคืนส่วนที่เกินเข้าเป๋าตัง ส่วนลดที่แอปแสดงคิดจากการเดินทางไปกลับในวันเดียวกัน เพดานของนักเรียน นักศึกษาคือ 30 บาท คนอื่น 40 บาท','baht. The gate charges the regular price, then the excess is refunded to Paotang. The discount the app shows assumes a round trip on the same day. The ceiling is 30 baht for students and 40 baht for everyone else.'],
['ลงทะเบียนในเป๋าตังตั้งแต่ 15 ธ.ค. · เลือก 1 สิทธิ','Register in Paotang from 15 Dec · choose 1 offer'],['ลงทะเบียน 15 ธ.ค. 69 ในเป๋าตัง','Register on 15 Dec 2026 in Paotang'],['ลงทะเบียนได้แล้วในเป๋าตัง','Registration is open in Paotang'],['ลงทะเบียนบัตรของตัวเอง 1 ใบ','Register 1 card of your own'],['วิธีลงทะเบียน','How to register'],['ดูวิธีลงทะเบียน','See how to register'],
['เริ่มใช้ 1 ม.ค. 2570 · แตะบัตรใบเดิมเข้า–ออก','Starts 1 Jan 2027 · tap the same card in and out'],['เริ่มสิทธิ 1 ม.ค. 2570','Offer starts 1 Jan 2027'],['ตัวอย่าง เริ่มจริง 1 ม.ค. 2570','Example. Starts for real on 1 Jan 2027'],['ม.ค. – 31 ธ.ค. 2570','Jan – 31 Dec 2027'],
['เลือก 17–45 บาท/เที่ยว หรือ 40 บาท/วัน (นร./นศ. 30)','Choose 17–45 baht/trip or 40 baht/day (students 30)'],['ทำตาม 4 ขั้นตอน','Follow 4 steps'],['เปิดเป๋าตัง →','Open Paotang →'],['กรอกข้อมูลบัตรที่ร่วมรายการ แล้วยืนยันเงื่อนไข','Enter the details of the card in the offer, then accept the terms'],['ยืนยันตัวตน หากแอปขอ','Verify your identity if the app asks'],['รอผลลงทะเบียนสำเร็จ','Wait for the registration to succeed'],
['ยืนยันแล้วเปลี่ยนสิทธิหรือบัตรได้รวม 1 ครั้ง','After you confirm, you can change the offer or the card once in total'],['รับส่วนลดยังไง','How you get the discount'],['เข้าเป๋าตังภายใน 3 วัน','into Paotang within 3 days'],['เข้าเป๋าตัง','into Paotang'],['ภายใน 3 วัน','within 3 days'],
['ที่ลงทะเบียนในเป๋าตัง (เปิดลงทะเบียน 15 ธ.ค. 2569) ใช้บัตรใบเดียวแตะเข้าออกทุกช่วง เปลี่ยนสายภายใน 30 นาทีที่จุดเชื่อมต่อ และเดินทางรวมไม่เกิน 3 ชั่วโมง ที่ประตูจะตัดเงินเต็มราคาก่อน แล้วคืนส่วนที่เกิน 45 บาทเข้าเป๋าตังภายใน 3 วัน บัตร','registered in Paotang (registration opens 15 Dec 2026) use one card to tap in and out on every leg. Change lines within 30 minutes at the interchange, with a total journey of no more than 3 hours. The gate charges the full price first, then refunds the part over 45 baht to Paotang within 3 days. Card'],
['ที่ได้รับอนุญาต','that are allowed'],['ที่มาของข้อมูล','Data sources'],['เก็บเมื่อ','Collected on'],['รอไม่เกิน','Wait no more than'],['และ','and'],['หรือ','or'],['กับ','with'],['พบ','Found'],['ไป','to'],['บน','on'],['เท่านั้น','only'],['ต้องใช้','Use'],['ใบเดิมและ','the same card and'],
['ดูรายชื่อบัตรและเงื่อนไขทางการ','See the official card list and terms'],['กดแบนเนอร์มาตรการรถไฟฟ้า','Tap the rail-fare measures banner'],['แอปนี้ไม่ใช่สื่อทางการ ตรวจสอบประกาศล่าสุดก่อนใช้สิทธิ','This app is not an official source. Check the latest announcement before using the offer.'],['อ่านก่อน','Read first'],
['เลื่อนลง แล้วเลือก','Scroll down, then choose'],['เพิ่มลงในหน้าจอหลัก','Add to Home Screen'],['เพิ่มไปยังหน้าจอโฮม','Add to Home Screen'],['เพิ่ม','Add'],['มุมขวาบนของ','at the top right of'],['สี่เหลี่ยมมีลูกศรชี้ขึ้น) ที่แถบล่าง','a square with an arrow pointing up) on the bottom bar'],
// menu, settings, install
['ตั้งค่า','Settings'],['เปลี่ยนธีม','Change theme'],['โหมดมืด','Dark mode'],['เปลี่ยนภาษา','Change language'],['ภาษา · เร็วๆ นี้','Language'],['เปลี่ยนภาษา (เร็วๆ นี้)','Change language'],['เกี่ยวกับแอปและเครดิต','About the app and credits'],['เกี่ยวกับแอป','About the app'],
['ดาวน์โหลด','Download'],['ติดตั้งเป็นแอป','Install as an app'],['ติดตั้งเลย','Install now'],['ติดตั้งแอป','Install the app'],['ติดตั้งจาก','Install from'],['ติดตั้ง','Install'],['กำลังติดตั้งแอป อาจใช้เวลา 1–2 นาที','Installing the app. This may take 1–2 minutes'],['กำลังติดตั้ง','Installing'],['กำลังอัปเดตแอป','Updating the app'],['มีเวอร์ชันใหม่ รอสักครู่ แอปจะเปิดใหม่เอง','A new version is available. Wait a moment and the app will reopen by itself'],
['เปิดเต็มจอเหมือนแอปทั่วไป ใช้ได้แม้ไม่มีเน็ต','Opens full screen like any app and works without internet'],['ไอคอนจะอยู่บนหน้าจอ ใช้ได้แม้ไม่มีเน็ต','– the icon sits on your home screen and works without internet'],['จะอยู่บนหน้าจอโฮม เปิดเต็มจอ','sits on your home screen and opens full screen'],['ไอคอน','– the icon'],
['แชร์','Share'],['เท่านั้น ติดตั้งจาก','only. Installing from'],['บน iPhone ไม่ได้','on iPhone does not work'],
// about
['แอปนี้ไม่ใช่แอปของผู้ให้บริการรายใด ราคาที่แสดงใช้เพื่อวางแผนเท่านั้น ราคาจริงให้ยึดตามที่สถานีและประกาศของผู้ให้บริการ','This app does not belong to any operator. The prices shown are for planning only; for the real price, follow the station and the operator’s announcements.'],
['ไม่ใช่แอปทางการ','Not an official app'],['จัดทำโดย','Made by'],['ผู้จัดทำ','Made by'],['ของตัวเอง','your own'],['แผนที่เส้นทาง: แผนที่รถไฟฟ้าบีทีเอส (','Route map: BTS rail map ('],['ลงวันที่ 14 พ.ค. 2568 ลิขสิทธิ์เป็นของเจ้าของแผนที่','dated 14 May 2025, copyright held by the map’s owner.'],['ปุ่มเมนูและปุ่มสลับธีม ดัดแปลงจาก','The menu and theme buttons are adapted from'],['ฟอนต์:','Fonts:'],['โดย','by'],
['สงวนลิขสิทธิ์ (','All rights reserved ('],['สงวนลิขสิทธิ์','All rights reserved'],['ห้ามคัดลอก แก้ไข หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาต ส่วนที่เป็นของผู้อื่นตามรายการเครดิตเป็นไปตามลิขสิทธิ์ของเจ้าของแต่ละราย','Do not copy, modify or republish without permission. Parts that belong to others, as listed in the credits, remain under their owners’ copyright.'],['เครดิต','Credits'],
['ที่ซื้อได้ที่สถานี','that can be bought at the station'],['ต้องใช้','needs'],['เปลี่ยนภาษา','Change language'],
['แบบเดิมตั้งแต่','The original option since'],
['เปิด 05:00 · ปิด 01:00','Open 05:00 · close 01:00'],['ยังไม่มีเวลาเปิด–ปิด','No opening times yet'],['ราว 05:00 –','About 05:00 –'],['ขบวนสุดท้ายจากสยาม 00:02 ไปได้ทุกสถานี','Last train from Siam 00:02, to any station'],['ขบวนสุดท้ายจากสยาม 00:15 ไปถึงสถานีปลายทาง','Last train from Siam 00:15, to the end of the line only'],
['ยังไม่พบเวลาเปิด–ปิดบนเว็บไซต์ทางการ','Opening and closing times are not stated on the official website'],['ขบวนแรกราว 05:00','First train about 05:00'],['ขบวนสุดท้ายราว 23:45','Last train about 23:45'],['ขบวนสุดท้ายราว 23:40','Last train about 23:40'],['อ่านจากตารางเดินรถ ไม่ใช่เวลาที่ประกาศ','Read from the timetable, not a stated time'],
['รถออกจากต้นทางทุกวัน 06:00 – 23:40','Buses leave the terminals daily 06:00 – 23:40'],['ความถี่ต่างกันระหว่างวันธรรมดากับวันหยุด','Frequency differs between weekdays and holidays'],
['เวลาของ BTS สายสีเหลือง สายสีชมพู สายสีแดง และ BRT มาจากเว็บไซต์ผู้ให้บริการ ณ 18 ธ.ค. 2569 ส่วนสายสีน้ำเงิน สายสีม่วง สายสีทอง และแอร์พอร์ต เรล ลิงก์ มาจากข้อมูลที่รวบรวมจากสื่อภายนอก ยังไม่ได้ตรวจกับเว็บไซต์ทางการ ตรวจประกาศล่าสุดก่อนเดินทาง','Times for the BTS, Yellow, Pink and Red lines and BRT come from the operators’ websites as of 18 Dec 2026. Times for the Blue, Purple and Gold lines and the Airport Rail Link come from information gathered from outside media and have not been checked against the official websites. Check the latest announcement before you travel.'],
['เปิด 06:00 · ปิด 24:00','Open 06:00 · close 24:00'],['เปิด 05:30–06:00 · ปิด 24:00','Open 05:30–06:00 · close 24:00'],['เปิด 05:30 · ปิด 24:00','Open 05:30 · close 24:00'],
['24:00 เป็นกรอบเวลาให้บริการโดยรวม ขบวนแรกและขบวนสุดท้ายของแต่ละสถานีและทิศทางไม่เท่ากัน','24:00 is the system’s overall service window. First and last trains differ by station and direction.'],
['เปิดทุกวัน 06:00 – 24:00','Open daily 06:00 – 24:00'],['เปิดทุกวัน 05:30 – 24:00','Open daily 05:30 – 24:00'],['จันทร์–ศุกร์ 05:30 – 24:00','Monday–Friday 05:30 – 24:00'],['เสาร์–อาทิตย์และวันหยุดนักขัตฤกษ์ 06:00 – 24:00','Saturday–Sunday and public holidays 06:00 – 24:00'],
['ขบวนสุดท้ายจากคลองสานราว 23:35 ถ้าจะต่อ BTS สายสีเขียวให้ทันทุกสถานี','Last train from Khlong San about 23:35 if you want to connect to every Green Line station'],['เข้าสถานีได้ตั้งแต่ 05:10','Stations open for entry from 05:10'],

// the fare table page
['กรองปลายทาง เช่น สยาม,','Filter destinations, e.g. Siam,'],['กรองปลายทาง','Filter destinations'],['คือราคาบัตร','is the price of the card'],['จากสถานีที่เลือกไปทุกสถานี','from the chosen station to every station'],['จากสถานี','From station'],['จาก','from'],['ตั๋วเที่ยวเดียว / เหรียญ','Single-journey ticket / token'],
['ตารางค่าโดยสารรถไฟฟ้าทุกสถานี','Rail fare table for every station'],['ตารางค่าโดยสาร','Fare table'],['ตาราง','Table'],['ทุกสาย','All lines'],['ทุก','All'],['ที่แอปบวกจากราคาของแต่ละสายเอง เพราะเว็บ','that the app adds up from each line’s own price, because the website'],
['พิมพ์ชื่อสถานี หรือรหัส เช่น สยาม,','Type a station name or code, e.g. Siam,'],['ราคา “เติมเงิน” ของ','“Stored value” price of'],['และ “บัตรโดยสาร” ของ','and “Ticket” price of'],['ราคาสำหรับ','Price for'],['เรียงจากถูกไปแพง','sorted from cheapest'],['สถานี เรียงจากถูกไปแพง','stations, sorted from cheapest'],
['ราคาที่ติดป้าย “รวม 2 ระบบ” หรือ “รวม 3 ระบบ” คือค่าโดยสารของแต่ละระบบบวกกัน เปลี่ยนระบบที่สถานีเชื่อมต่อที่ถูกที่สุดสำหรับผู้โดยสารประเภทที่เลือก ไม่ใช่ราคาที่ผู้ให้บริการประกาศ ราคาที่ติดป้าย “ราคาคำนวณ” คือราคา','A price tagged “Total 2 systems” or “Total 3 systems” is each system’s fare added together, changing systems at the cheapest interchange for the chosen passenger type. It is not a price the operators announce. A price tagged “Calculated” is a price'],
['เลือกสถานีต้นทาง แล้วดูราคาไปทุกสถานี แตะชื่อปลายทางเพื่อดูเส้นทางบนแผนที่','Choose a start station to see the price to every station. Tap a destination to see the route on the map'],['เลือกสถานีต้นทางด้านบน แล้วตารางจะแสดงราคาไปทุกสถานี','Choose a start station above and the table will show the price to every station'],
['ไม่พบปลายทางที่ตรงกับ “','No destination matches “'],['ไม่มีราคาคู่นั้น หรือให้ราคาที่ไม่ได้รวมค่าสายสีเหลือง','No price for that pair, or the price given leaves out the Yellow Line'],['ไม่มีราคาเด็กบนหน้าเว็บ','no child price on the website'],['แผนที่','Map'],['โดย','by'],
];
const MAP=new Map(DICT);
let RE=null;
function build(){   // station names join the dictionary (a note from the fare engine may name a station), longest first
  const st=window.DATA&&window.DATA.stations||[];
  for(const x of st)if(!MAP.has(x.th))MAP.set(x.th,en(x));
  const keys=[...MAP.keys()].sort((a,b)=>b.length-a.length);
  RE=new RegExp(keys.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
}
const MON='Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec';
const cache=new Map();
function tr(s){
  if(!TH.test(s))return s;
  let hit=cache.get(s); if(hit!==undefined)return hit;
  if(!RE)build();
  const lead=s.match(/^\s*/)[0], trail=s.match(/\s*$/)[0];
  let o=s.trim().replace(RE,m=>' '+MAP.get(m)+' ');
  o=o.replace(new RegExp('\\b('+MON+')\\s+(25\\d\\d)\\b','g'),(_,m,y)=>m+' '+(y-543))   // Buddhist years -> Gregorian
     .replace(new RegExp('\\b('+MON+')\\s+(\\d\\d)\\b','g'),(_,m,y)=>m+' 20'+(y-43));
  o=o.replace(/\s{2,}/g,' ').replace(/\s+([,.):])/g,'$1').replace(/\(\s+/g,'(').trim();
  hit=lead+o+trail; if(cache.size>2000)cache.clear(); cache.set(s,hit); return hit;
}

/* ---------- page text: swap what is on screen, then keep up with what the app draws ---------- */
const ATTR=['aria-label','title','placeholder','alt','data-label'];
const done=new WeakMap();      // text node / element -> {attr or '': [thai, english]}
function doText(n){
  const v=n.nodeValue; if(!TH.test(v)||(n.parentElement&&n.parentElement.closest('[lang=th]')))return;
  const e=tr(v); if(e===v)return;
  done.set(n,{'':[v,e]}); n.nodeValue=e;
}
function doAttrs(el){
  for(const a of ATTR){const v=el.getAttribute&&el.getAttribute(a); if(v&&TH.test(v)){const e=tr(v); if(e!==v){const d=done.get(el)||{}; d[a]=[v,e]; done.set(el,d); el.setAttribute(a,e);}}}
}
const SKIP={acceptNode:n=>n.nodeType===1&&(/^(SCRIPT|STYLE)$/.test(n.tagName)||n.getAttribute('lang')==='th')?2:1};   // an element marked lang=th keeps its Thai   // 2 = reject the whole subtree
function walk(root,fn){
  if(root.nodeType===3){fn.text(root);return;}
  if(root.nodeType!==1||/^(SCRIPT|STYLE)$/.test(root.tagName))return;
  fn.attrs(root);
  const w=document.createTreeWalker(root,5,SKIP);   // elements and text
  for(let n=w.nextNode();n;n=w.nextNode()){if(n.nodeType===3)fn.text(n);else fn.attrs(n);}
}
function undoText(n){const d=done.get(n); if(d&&d['']&&n.nodeValue===d[''][1])n.nodeValue=d[''][0]; done.delete(n);}
function undoAttrs(el){const d=done.get(el); if(!d)return; for(const a in d)if(el.getAttribute(a)===d[a][1])el.setAttribute(a,d[a][0]); done.delete(el);}
const FORWARD={text:doText,attrs:doAttrs}, BACK={text:undoText,attrs:undoAttrs};
let mo=null;
function observe(on){
  if(!on){if(mo){mo.disconnect();mo=null;}return;}
  if(mo)return;
  mo=new MutationObserver(list=>{
    mo.disconnect();   // our own edits are not news
    for(const m of list){
      if(m.type==='childList')m.addedNodes.forEach(n=>walk(n,FORWARD));
      else if(m.type==='characterData')doText(m.target);
      else doAttrs(m.target);
    }
    mo.observe(document.body,OPTS);
  });
  mo.observe(document.body,OPTS);
}
const OPTS={childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR};

const fns=[];
function apply(){
  document.documentElement.lang=lang;
  if(!document.body)return;
  if(lang==='en'){walk(document.body,FORWARD);document.title=tr(document.title);observe(true);}
  else{observe(false);walk(document.body,BACK);}
}
function set(l){
  if(l===lang||(l!=='th'&&l!=='en'))return;
  lang=l; try{localStorage.setItem(KEY,l);}catch(e){}
  if(l==='th')docTitle&&(document.title=docTitle);
  apply(); fns.forEach(f=>f(l));
}
let docTitle='';
const start=()=>{docTitle=document.title; if(lang==='en')apply();};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start); else start();
window.LANG={get:()=>lang,set,on:f=>{fns.push(f);},nm,alt,en,tr,DICT};
})();
