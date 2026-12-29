; LullRest NSIS installer hooks.
;
; Clean upgrade: before copying the new files, silently uninstall any previous installation
; in "update" mode (`/UPDATE`), which keeps user data (config / stats in %APPDATA%), the
; autostart entry and Start-menu / desktop shortcuts. Then the regular install continues
; (also silent when the installer was launched with `/S`, e.g. by the in-app updater).
;
; Safety:
; - The in-app updater only launches this installer after the download's signature has been
;   verified, so a broken download can never remove the working version.
; - If the old uninstaller is missing or fails, we simply fall through to the default
;   in-place overwrite install instead of aborting.

!macro NSIS_HOOK_PREINSTALL
  ; Previous install directory recorded by an earlier LullRest installer (HKCU for currentUser).
  ReadRegStr $R8 SHCTX "${MANUPRODUCTKEY}" ""
  ${If} $R8 != ""
  ${AndIf} ${FileExists} "$R8\uninstall.exe"
    ; Make sure the old app is not running (kills it silently in /S or /UPDATE mode).
    !insertmacro CheckIfAppIsRunning "$R8\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

    ; Run the old uninstaller in place (`_?=`) so ExecWait really waits for it.
    ClearErrors
    ExecWait '"$R8\uninstall.exe" /S /UPDATE _?=$R8' $R9
    ${IfNot} ${Errors}
    ${AndIf} $R9 = 0
      ; An in-place uninstaller cannot delete itself; remove it (the new one is written later).
      Delete "$R8\uninstall.exe"
      ; Remove the old directory only if it is now empty and differs from the target.
      ${If} $R8 != $INSTDIR
        RMDir "$R8"
      ${EndIf}
    ${EndIf}
    ; Restore the output path for the regular install section.
    SetOutPath $INSTDIR
  ${EndIf}
!macroend
