# DuitKu Admin (aplikasi terpisah)

Isi folder ini = HANYA untuk admin. Aplikasi pengguna ada di zip lain (DuitKu-v48-User.zip).
Admin dan pengguna memakai Firebase yang sama (proyek duitku-4583c), tapi dipasang di alamat yang berbeda.

## Pasang (sekali saja)
1. Buat repositori GitHub BARU, mis. `DuitKu-Admin`, lalu upload semua isi folder ini (index.html, admin-app.js, admin-app.css, firebase-config.js).
2. Vercel → Add New → Project → pilih repositori `DuitKu-Admin` → Deploy. Kamu dapat alamat baru, mis. `duitku-admin.vercel.app`.
3. Firebase Console → Authentication → Settings → Authorized domains → Add domain → tulis alamat admin tadi (tanpa https://).
4. Firestore → Rules → tempel aturan di bawah → Publish (aturan ini milik database bersama, jadi cukup sekali; kalau sudah pernah dipasang, lewati).
5. Buka alamat admin → Masuk dengan Google memakai fadhilabyan2008@gmail.com.

## Aturan Firestore
```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function isAdmin() {
      return request.auth != null
        && request.auth.token.email == 'fadhilabyan2008@gmail.com'
        && request.auth.token.email_verified == true;
    }
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
    match /duitku_users/{uid} {
      allow create, update: if request.auth != null && request.auth.uid == uid;
      allow read: if isAdmin() || (request.auth != null && request.auth.uid == uid);
      allow delete: if isAdmin();
    }
    match /duitku_feedback/{id} {
      allow create: if request.auth != null && request.resource.data.uid == request.auth.uid;
      allow read, update, delete: if isAdmin();
    }
  }
}
```
Menu aturan: Firebase Console → Databases & Storage → Firestore → tab Rules
(atau langsung: https://console.firebase.google.com/project/duitku-4583c/firestore/rules).

## Fitur
Ringkasan, daftar akun yang pernah masuk (nama, email, cara masuk, login terakhir, online), dan masukan pengguna.
Data keuangan pengguna tidak bisa dibaca admin.
