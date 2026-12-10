const APP_CONFIG = {
  // Thay bằng URL Web App sau khi Deploy Google Apps Script
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxkn5W8zDCAyWImIJe1RvU-J8n4Mw4WvGTAKa4Y2u8K83Ga5IG1oBYUmDmYhkgO8ttOiA/exec',
  STORAGE_TOKEN_KEY: 'msec_admin_session_token',
  STORAGE_USER_KEY: 'msec_admin_session_user',
  IDLE_TIMEOUT_MS: 30 * 60 * 1000 // Tự động đăng xuất sau 30 phút không thao tác
};