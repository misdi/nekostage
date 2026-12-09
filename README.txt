NEKOSTAGE 0.5 - visualizer band kartun
by nekonotpoi

APA INI
  Band kartun 5 orang (RIKU drum, KAI gitar, MIRA bass, SORA keyboard, NEKO vokal)
  main di panggung 3D, gerakannya ngikutin lagu kamu. Hasilnya bisa di-export jadi MP4.

ISI FOLDER
  nekostage.exe   mesin app (dibuat dari BUILD.bat, lihat di bawah)
  web\           tampilan app. Boleh diedit tanpa compile ulang: ubah file, lalu refresh browser.
  web\assets\   gambar karakter, alat musik, crowd, panggung
  backend\       source code Rust untuk nekostage.exe
  tools\         script Python untuk motong sheet gambar hijau jadi aset
  media\         lagu yang kamu masukkan (dibuat otomatis)
  projects\      project yang disimpan (dibuat otomatis)
  exports\       hasil video (dibuat otomatis)

PERTAMA KALI (cukup sekali)
  1. Install Rust: buka https://rustup.rs , download rustup-init.exe, jalankan, pilih opsi 1.
     Kalau ditawari Visual Studio Build Tools, setujui (butuh beberapa GB, sekali saja).
  2. Double-click BUILD.bat. Tunggu sampai muncul "Selesai". Muncul nekostage.exe.
  3. Untuk export video: download ffmpeg (https://www.gyan.dev/ffmpeg/builds/ ,
     pilih ffmpeg-release-essentials.zip), ambil bin\ffmpeg.exe, taruh di sebelah nekostage.exe.
  Paling gampang: download NEKOSTAGE-windows.zip dari halaman Releases di GitHub.
  Isinya sudah ada nekostage.exe dan ffmpeg.exe, tinggal extract lalu double-click.

TEMPLATE BAWAAN
  Pas dibuka, app langsung memuat project "template_band": 5 stems (media\*.flac), 160 BPM,
  kamera sudah diarahkan per bar (intro SORA-KAI-MIRA, NEKO masuk saat vokal, RIKU saat drum masuk,
  chorus pakai wide + crash + confetti, momen a cappella close up NEKO, outro orbit).
  Tekan Spasi untuk play. Ganti stem sendiri lewat mode STEMS, lalu "Deteksi beat otomatis".
  File template: web\templates\template_band.json (dibuat ulang oleh tools\make_template.py).

CARA PAKAI
  1. Double-click nekostage.exe. Jendela hitam muncul dan browser kebuka otomatis.
     Jangan tutup jendela hitamnya selama app dipakai.
  2. AUTO: klik "Pilih file..." di panel Audio, pilih lagu (mp3, wav, flac, ogg, m4a).
     Ketukan drum, tempo, bagian main tiap pemain, kamera dan efek langsung diisi ke timeline.
  3. STEMS: klik tombol STEMS di atas, lalu isi file per pemain (drum, gitar, bass,
     keyboard, vokal). Tiap pemain digerakkan track-nya sendiri, lebih akurat dari AUTO.
  4. Atur outfit pemain (panel kiri), crowd, efek panggung, kamera (otomatis atau manual).
  5. Simpan / Buka untuk project. Export video untuk bikin MP4 (16:9 atau 9:16 Shorts).

TIMELINE (bawah, kayak video editor)
  Baris     : Audio · RIKU Drum (kick, snare, hi-hat, crash) · KAI Gitar · MIRA Bass · SORA Keyboard
              · NEKO Vokal · Kamera · Efek (confetti)
  Aturan    : pemain cuma gerak di bagian yang ada kotak "main"/"nyanyi" di barisnya.
              RIKU gerak kalau ada ketukan drum di dekat situ.
  Deteksi beat otomatis : isi ulang seluruh timeline dari lagu (ketukan, bagian main, kamera, efek).
  Klik di baris drum/efek        tambah ketukan / confetti
  Seret di baris pemain           bikin bagian main baru
  Seret kotak / ujung kotak       geser / ubah panjang
  Klik kanan (atau Alt+klik)      hapus
  Dobel klik di baris kamera      potong klip kamera jadi dua, lalu pilih shot & pemain di toolbar
  Kamera otomatis                 isi ulang jalur kamera saja
  Scroll = geser, Ctrl+scroll = zoom, Seluruh lagu = lihat semua, Ctrl+Z = undo, Delete = hapus pilihan
  Snap ke ketukan                 semua yang digeser nempel ke grid 1/16

JALUR EFEK (bawah kamera)
  Warna lampu    : klip warna per bagian lagu. Klik klip lalu pilih warna di toolbar,
                   atau klik warna di panel kanan (mengubah klip di posisi playhead). Dobel klik = potong.
  Confetti       : klik = tambah ledakan confetti
  Strobe / Asap  : seret = bagian di mana strobe (ikut snare) / asap nyala
  Energi crowd   : klik = tambah titik, seret titik naik/turun = crowd makin heboh/santai, klik kanan = hapus
  Klip kamera    : toolbar punya pilihan transisi per klip (cut / halus)

IMPORT
  Import gambar sendiri (panel kiri): sheet latar hijau dari prompt doc -> dipotong otomatis.
    Jenis: ekspresi wajah 3x3, outfit 1 set, outfit 3 kolom, gitar/bass, crowd 2x4.
    Disimpan di web\assets\custom (pakai nekostage.exe) dan muncul di pilihan dengan tanda bintang.
  Import MIDI (toolbar timeline): file .mid dari FL Studio/DAW. Tiap track bisa jadi drum RIKU
    (peta General MIDI) atau bagian main pemain lain. Pas 100% sama not di DAW.

PANGGUNG & ALAT
  Panggung: FESTIVAL, CLUB, IDOL ARENA (crowd & warna lampu ikut menyesuaikan).
  Crowd: FESTIVAL, IDOL FANS, METAL. Tiap pemain bisa ganti outfit (7 pilihan) dan alat:
  drum 4 gaya, gitar 5, bass 4, keyboard 4 (termasuk keytar & grand piano), mic 4.

EXPORT
  Resolusi 720p / 1080p / Shorts 1080x1920 / 1440p / 4K, 30 atau 60 fps.
  Isi "Dari" dan "Sampai" untuk export sebagian lagu (mis. 0:51 sampai 1:18 untuk Shorts).
  Mode 9:16 otomatis menjaga pemain tetap di tengah.

TOMBOL
  Spasi              play / pause
  Klik timeline      loncat ke detik itu
  Klik pemain        kamera fokus ke pemain itu (mode manual)

KALAU ADA MASALAH
  - Browser nggak kebuka: buka manual alamat yang tertulis di jendela hitam (http://127.0.0.1:7777/).
  - Export gagal: cek ffmpeg.exe ada di sebelah nekostage.exe.
  - Ketukan kurang pas di AUTO: pakai mode STEMS dengan track drum terpisah.
