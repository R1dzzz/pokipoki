# PokiPoki

Web app belajar bahasa Jepang (Jepang → Indonesia), gratis selamanya, oleh **DYSTANCEE WORKS**.
Flashcard FSRS, jalur terpandu bertahap (N5 dan N4 terisi; N3–N1 masih kosong), latihan, deck pribadi, diamond, quest, toko koleksi, foto profil, centang biru admin, tema (termasuk Liquid Glass), teman, peringkat, dan battle real-time. Bisa dipasang sebagai aplikasi (PWA).

Alamat aplikasi: https://pokipoki-learn.vercel.app

## Struktur proyek

```
src/
  main.tsx, App.tsx      sesi login, navigasi, undangan battle
  lib/                   supabase, data + FSRS + antrean offline, kana/romaji, pengaturan, impor
  components/            avatar dan logo (SVG), komponen UI
  pages/                 satu file per layar (Home, Learn, Study, Practice, Battle, Admin, dst.)
  team.ts                data tim di halaman Tentang
  styles.css             tema
supabase/migrations/     skema, RLS, dan fungsi server (jalankan berurutan)
public/                  ikon PWA, folder logo pihak ketiga (brand/)
scripts/icons.mjs        pembuat ikon PNG dari icon.svg
vercel.json              header keamanan dan cache
```

## Supabase

Proyek yang sudah disiapkan: `pokipoki` (region Singapura). Skema sudah terpasang, jadi tidak perlu menjalankan SQL lagi.

Atur dua hal ini di supabase.com/dashboard (bisa lewat Chrome di HP):

1. **Authentication → Sign In / Providers → Email**: matikan **Confirm email**.
   Email bawaan Supabase hanya terkirim ke anggota tim proyek, jadi pendaftar umum tidak akan menerima email konfirmasi.
   Kalau ingin konfirmasi email dan "lupa kata sandi" berfungsi untuk umum, pasang SMTP sendiri (Authentication → Emails → SMTP Settings).
2. **Authentication → URL Configuration**: isi **Site URL** dengan `https://pokipoki-learn.vercel.app`, dan tambahkan alamat yang sama ke **Redirect URLs**.

Catatan: proyek Supabase gratis dijeda otomatis kalau lama tidak dipakai. Aktifkan lagi dari dashboard.

### Memakai proyek Supabase lain

Buat proyek baru, buka **SQL Editor**, jalankan semua file di `supabase/migrations/` berurutan (`0001` sampai `0009`; di `0009` ganti alamat proyeknya), pasang fungsi `supabase/functions/push` dengan *Verify JWT* dimatikan, lalu isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di Vercel.

Kunci *publishable/anon* memang aman berada di browser; aksesnya dibatasi Row Level Security. **Jangan** pernah memasukkan kunci `service_role`/`secret` ke aplikasi atau GitHub.

## GitHub dan Vercel dari HP Android

1. Buka github.com/new, buat repo (Private), lalu unggah kode (atau minta Claude yang mendorongnya).
2. Buka vercel.com/new, masuk dengan GitHub, pilih repo ini, **Import**.
3. Framework terdeteksi **Vite**. Biarkan pengaturan bawaan, tekan **Deploy**.
4. Salin alamat hasil deploy ke pengaturan Supabase di atas.

Setiap perubahan yang masuk ke branch `main` akan di-deploy otomatis. Untuk mengedit dari HP: buka file di GitHub → ikon pensil → **Commit changes**.

Pasang di Android: buka situsnya di Chrome → menu ⋮ → **Instal aplikasi**.

## Menjadi admin

Ada satu **pemilik** yang bisa menambah dan mencabut admin dari dalam aplikasi:
**Saya → Admin → Kelola admin**, isi email orang yang sudah daftar, tekan **Jadikan admin**.

Untuk proyek Supabase baru, tentukan pemilik pertama lewat **SQL Editor** (ganti emailnya):

```sql
update profiles set role = 'admin', is_owner = true
where id = (select id from auth.users where email = 'emailanda@contoh.com');
```

## Mengisi materi

File materi (`pokipoki-materi.json`) sengaja **tidak** disimpan di repo.

1. Admin → **Impor** → pilih `pokipoki-materi.json`. Semua kartu masuk antrean tinjauan.
2. Admin → **Tinjau materi**:
   - **Siap**: cocok dengan sumber, bisa **Setujui semua**.
   - **Dugaan salah**: kemungkinan salah ketik di sumber. Cek usulannya, lalu *Pakai*, *Edit*, atau *Tolak*.
   - **Saran AI**: cara baca/arti dibuat AI karena sumber hanya berisi kanji. Periksa dulu.
   - **Duplikat?**: bandingkan lalu setujui atau tolak.
3. Di daftar **Terbit**, tekan **Pilih 10 kartu tamu**. Tanpa ini, tamu tidak melihat kartu apa pun.

Impor TXT/CSV/PDF memakai format per baris `Jepang | cara baca | arti`.

Label level "perkiraan" berarti level tersebut tidak disebut oleh sumber.

## Urutan belajar

Kata Benda 150 → Kata Kerja 60 → Kata Sifat 60 → Kata Benda Tambahan → Kata Kerja Tambahan → Kata Sifat Tambahan → Kanji N5 → Kata Sifat JLPT N5 → Perubahan Kata Kerja → Kanji N4. Kanji Larangan ada di tab K3.

Urutan di dalam tiap tahap mengikuti urutan baris di file sumber. Kata yang sudah muncul di tahap sebelumnya tidak diulang.
Nama tahap ada di `STAGES` pada `src/lib/data.ts`; posisi kartu disimpan di kolom `ord` (tahap × 10000 + nomor urut).

## Koleksi, foto, dan centang biru

- Harga dan kepemilikan barang ada di database (`supabase/migrations/0006_shop.sql`). Pembelian diproses server.
- Foto profil diunggah dari halaman Saya, diperkecil di HP, lalu disimpan di bucket publik `avatars`. Admin bisa menghapus foto pengguna dari Saya → Admin → Admin & centang.
- Centang biru hanya untuk admin, dinyalakan atau dimatikan di panel yang sama.
- Ikon: [Phosphor](https://phosphoricons.com) (MIT). Gambar koleksi: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT) dan cetak Tōkaidō karya Hiroshige (domain publik).

## Teman, chat, kotak masuk, dan event

- Setiap pengguna punya UID 9 angka (tampil di profil). Teman bisa dicari lewat nama atau UID.
- Chat: ruang global dan pesan pribadi, dengan lapor dan blokir. Admin bisa memoderasi ruang global dan pesan yang dilaporkan (Admin → Laporan), tidak membaca chat pribadi lain.
- Kotak masuk berisi pengumuman dan hadiah. Kirim dari **Saya → Admin → Pesan & hadiah**. Hanya pemilik yang bisa mengirim hadiah, ditambah admin yang diizinkan pemilik di Admin & centang.
- Paket Tahun Baru 2027 ada di panel yang sama. Tekan paketnya lalu **Kirim**; kalau dikirim sebelum 1 Januari, hadiahnya muncul otomatis jam 00.00.
- Starter pack hiragana & katakana ada di halaman Belajar.

## Notifikasi HP, tutorial, dan pembaruan

- Pesan kotak masuk juga dikirim sebagai notifikasi HP ke pengguna yang mengaktifkannya (tutorial, Kotak masuk, atau Pengaturan). Cron memeriksa tiap menit.
- Tutorial muncul sekali per akun dan bisa diulang dari Saya → Lainnya.
- Kalau ada versi baru, aplikasi menampilkan popup "Perbarui sekarang".

## Hal yang perlu diketahui

- Belum ada materi N3–N1, teks bacaan, rekaman audio, atau contoh kalimat, karena tidak ada di bahan sumber. Mendengar memakai suara Jepang bawaan perangkat (Text-to-Speech).
- Battle dinilai di server (waktu, jawaban, skor, rating). Arti kartu tetap bisa dilihat pengguna di pustaka, jadi ini tidak mencegah orang mencontek secara manual atau dengan skrip.
- Jadwal FSRS dihitung di perangkat, lalu disimpan ke server. Diamond hanya didapat dari belajar (tidak bisa dibeli), dibatasi per hari di server; level dihitung dari total diamond yang pernah didapat.
- Offline: kartu yang sudah tersimpan bisa direview, dan hasilnya dikirim saat online. Latihan, battle, dan fitur sosial butuh internet.
- Logo resmi Claude dan ChatGPT: unduh dari halaman brand masing-masing, simpan sebagai `public/brand/claude.svg` dan `public/brand/chatgpt.svg`. Tanpa file itu, halaman Tentang menampilkan namanya saja.
- Penyebutan LPKS X-JAPAN, Claude, dan ChatGPT bukan klaim kemitraan atau dukungan resmi. Pastikan LPK mengizinkan materinya dibagikan sebelum dipublikasikan.
- Instagram anggota tim diisi di `src/team.ts`.

## Pengembangan lokal (opsional, butuh Node 20.19+)

```bash
npm install
npm run dev
npm run build
```
