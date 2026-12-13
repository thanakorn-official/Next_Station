# ตั้งค่าสถิติผู้เข้าชม

เว็บนี้ใช้ GoatCounter สำหรับดูจำนวนการเข้าชมและผู้เข้าชมโดยประมาณ โดยไม่ต้องตั้งเซิร์ฟเวอร์เอง

1. สมัครและสร้างเว็บไซต์ใน GoatCounter แล้วคัดลอก Count endpoint ของเว็บไซต์ เช่น `https://your-site.goatcounter.com/count`
2. ใส่ endpoint นั้นใน `GOATCOUNTER_ENDPOINT` ที่ `app/js/analytics.js`
3. เผยแพร่เว็บใหม่ผ่าน GitHub Pages แล้วดูสถิติในแดชบอร์ด GoatCounter

ถ้ายังเว้น endpoint ว่าง เว็บจะไม่ส่งข้อมูลสถิติออกไป
