# Next Station

แผนที่ค่ารถไฟฟ้า BTS + MRT แบบแตะเลือกสถานีบนแผนที่ บอกเส้นทาง จุดเปลี่ยนสาย และราคาตามบัตรที่ถือ (Rabbit, EMV, บัตร/เหรียญ MRT; ผู้ใหญ่ นักศึกษา ผู้สูงอายุ เด็ก)

**เปิดใช้งาน:** https://thanakorn-official.github.io/Next_Station/
- iPhone: เปิดใน Safari → แชร์ → "เพิ่มไปยังหน้าจอโฮม"
- Android: เปิดใน Chrome → ปุ่ม "📲 ติดตั้งแอป"

ข้อมูลราคาดึงจากหน้าเว็บสาธารณะของ BTS และ BEM ราคาข้ามระบบ BTS↔MRT เป็นผลรวมสองระบบ ไม่ใช่ราคาทางการ แอปนี้ไม่ใช่แอปทางการของผู้ให้บริการ

| โฟลเดอร์ | เนื้อหา |
|---|---|
| `app/` | เว็บแอป (PWA) ที่ deploy ขึ้น GitHub Pages อัตโนมัติ |
| `data/` | ข้อมูลสถานี ราคาที่ดึงมา (JSONL) และ CSV แยกสาย |
| `scraper/` | สคริปต์ดึงข้อมูล (Playwright / Python) สร้าง `app/data.js` และทดสอบ |
| `tauri/` | แอป native (Rust + Tauri 2) สำหรับ Android / iOS ดู `tauri/README.md` |

อัปเดตข้อมูล: `python -X utf8 scraper/build_data.py` แล้ว push ขึ้น `main`
