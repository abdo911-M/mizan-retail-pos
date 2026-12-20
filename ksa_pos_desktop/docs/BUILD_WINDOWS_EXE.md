# Windows Executable Build Instructions (PyInstaller)

## 1. Prerequisites
- Windows 10/11 64-bit build machine
- Python 3.11+ virtual environment with `requirements.txt` installed
- Optional: Inno Setup 6 for creating a commercial Windows `.exe` installer wizard

## 2. Build the Portable Bundle
```powershell
cd ksa_pos_desktop
.venv\Scripts\activate
pyinstaller --clean --noconfirm build_windows.spec
```
Output folder: `dist\MizanRetailPOS\MizanRetailPOS.exe`

## 3. Code Signing & Installer Packaging
1. Sign `dist\MizanRetailPOS\MizanRetailPOS.exe` with an EV/OV Authenticode certificate using `signtool.exe`.
2. Package `dist\MizanRetailPOS\*` via Inno Setup to install into `C:\Program Files\MizanRetailPOS`, create Start Menu shortcuts, and keep customer data safely in `%USERPROFILE%\.mizan_pos`.
