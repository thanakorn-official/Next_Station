# Next Station: แอปค่ารถไฟฟ้ากรุงเทพ (Rust + Tauri 2)

หน้าจอใช้เว็บแอปเดิมใน `../app` ส่วนการคำนวณ (ราคา หาเส้นทาง ราคาตามบัตรที่ติ๊ก) ทำด้วย Rust ใน `fare-core`
หน้าเว็บเรียก Rust ผ่าน `__TAURI__.core.invoke('plan', {a, b, pref})` ถ้าเปิดเป็นเว็บธรรมดา (ไม่ได้อยู่ในแอป) จะใช้ `app/js/core.js` แทน ผลลัพธ์เหมือนกัน

```
tauri/
  fare-core/          Rust: ข้อมูล + ราคา + หาเส้นทาง + ราคาตามบัตร (ไม่มี dependency ของ Tauri)
    data/app_data.json   ข้อมูลที่ฝังในแอป (สร้างโดย tools/prepare.mjs)
    tests/               parity.rs = เทียบกับ JS ทุกคู่สถานี, data_consistency.rs = เทียบจำนวนสถานีกับข้อมูล BTS/BEM และตารางสายสีแดง ARL BRT
  src-tauri/          ตัวแอป Tauri (คำสั่ง `plan`) + gen/android
  tools/prepare.mjs   คัดลอก ../app ทั้งโฟลเดอร์ไป www/ และสร้าง app_data.json
  tools/gen_fixture.mjs  สร้างผลลัพธ์อ้างอิงจาก JS ให้ parity test
```

## ทุกครั้งที่อัปเดตข้อมูลหรือแก้หน้าเว็บ
```
python -X utf8 ../tools/build_data.py   # ข้อมูลใหม่ -> app/js/data.js (หรือ npm run build ที่โฟลเดอร์หลัก)
npm test                                # prepare + fixture + cargo test
```

## Windows (เดสก์ท็อป)
```
npm run dev       # เปิดแอปเพื่อทดลอง
npm run build     # สร้างตัวติดตั้ง (.msi / .exe)
```
ทดสอบแอปจริงแบบอัตโนมัติ: `node tools/prepare.mjs`, `cargo build` ใน `src-tauri/` แล้วรัน `npm run test:desktop` ที่โฟลเดอร์หลัก

## Android
ต้องมี Android Studio (JDK ที่มากับ Android Studio), Android SDK, NDK และตั้งค่าตัวแปร:
`JAVA_HOME` = `C:\Program Files\Android\Android Studio\jbr`, `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`, `NDK_HOME` = `%ANDROID_HOME%\ndk\<เวอร์ชัน>`
```
npx tauri android build --apk --debug --target aarch64    # APK ทดสอบ ติดตั้งลงมือถือได้เลย
npm run android:build                                      # release (ต้องตั้งค่าเซ็นแอปก่อนขึ้น Google Play)
```
APK ทดสอบอยู่ที่ `src-tauri/gen/android/app/build/outputs/apk/universal/debug/`

## iOS (ต้องใช้ Mac + Xcode)
Tauri สร้างโปรเจกต์ iOS ได้บน macOS เท่านั้น บน Mac ให้รัน:
```
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
npm install
npx tauri ios init
npm run ios:build          # หรือ npx tauri ios dev เพื่อลองบน simulator / iPhone
```
ติดตั้งลง iPhone ของตัวเองได้ด้วย Apple ID ฟรี (หมดอายุ 7 วัน) ขึ้น App Store ต้องสมัคร Apple Developer Program
