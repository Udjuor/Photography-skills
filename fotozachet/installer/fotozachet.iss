; Установщик программы «Turgutu:» (бывший ФотоЗачёт; Inno Setup 6)
; Собирается автоматически в GitHub Actions: ISCC.exe fotozachet\installer\fotozachet.iss
; Версия берётся из переменной окружения APP_VERSION.

#define MyAppName "Turgutu"
#define MyAppExe "Turgutu.exe"
#define MyAppVersion GetEnv("APP_VERSION")
#if MyAppVersion == ""
  #define MyAppVersion "0.0.0"
#endif

[Setup]
AppId={{8F2C6B1E-3D4A-4E7B-9C21-6A5F0D3B7E11}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher=Udjuor
AppPublisherURL=https://github.com/Udjuor/Photography-skills
AppSupportURL=https://github.com/Udjuor/Photography-skills
; AppId прежний — установка обновляет ФотоЗачёт, а не ставит вторую программу
DefaultDirName={autopf}\Turgutu
UsePreviousAppDir=no
UsePreviousGroup=no
DefaultGroupName=Turgutu
DisableProgramGroupPage=yes
UninstallDisplayName={#MyAppName}
UninstallDisplayIcon={app}\{#MyAppExe}
SetupIconFile=..\assets\icon.ico
OutputDir=..\..\dist
OutputBaseFilename=Turgutu-Setup-{#MyAppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
VersionInfoVersion={#MyAppVersion}
VersionInfoProductName={#MyAppName}
VersionInfoDescription=Установщик программы {#MyAppName}

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\..\build\{#MyAppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\Инструкция.txt"; DestDir: "{app}"; Flags: ignoreversion

[InstallDelete]
; убрать прежнюю версию ФотоЗачёт: программу и ярлыки (данные пользователя не трогаются)
Type: filesandordirs; Name: "{autopf}\FotoZachet"
Type: filesandordirs; Name: "{autoprograms}\ФотоЗачёт"
Type: files; Name: "{autodesktop}\ФотоЗачёт.lnk"
Type: filesandordirs; Name: "{localappdata}\FotoZachet\WebView2"

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"
Name: "{group}\Инструкция {#MyAppName}"; Filename: "{app}\Инструкция.txt"
Name: "{group}\Удалить {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExe}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExe}"; Description: "{cm:LaunchProgram,{#MyAppName}}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\Turgutu\WebView2"

[Code]
// закрыть прежний ФотоЗачёт, если он открыт, чтобы удалить его файлы
function PrepareToInstall(var NeedsRestart: Boolean): String;
var R: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM FotoZachet.exe', '', SW_HIDE, ewWaitUntilTerminated, R);
  Result := '';
end;
