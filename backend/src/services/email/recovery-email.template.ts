export type RecoveryEmailContent = {
  subject: string;
  text: string;
  html: string;
};

export const escapeHtml = (value: string) => value
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

// Image-free brand fallback: no external hosts, data URIs or authenticated assets.
export const brand = (small = false) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="${small ? 40 : 54}" valign="top" style="padding-right:${small ? 9 : 12}px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${small ? 36 : 50}"><tr><td height="${small ? 9 : 13}" bgcolor="#6334C7" style="background-color:#6334C7;background-image:linear-gradient(110deg,#8B35BA,#512297);border-radius:2px 2px 7px 7px;font-size:1px;line-height:1px;">&nbsp;</td></tr><tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${small ? 11 : 15}"><tr><td height="${small ? 23 : 32}" bgcolor="#6334C7" style="background-color:#6334C7;background-image:linear-gradient(130deg,#512297,#913DC0);border-radius:12px 0 12px 0;font-size:1px;line-height:1px;">&nbsp;</td></tr></table></td></tr></table>
</td><td style="color:#17142F;font-family:Arial,Helvetica,sans-serif;line-height:1.05;white-space:nowrap;"><span style="font-size:${small ? 17 : 25}px;font-weight:800;letter-spacing:-.6px;">TRIBUTACIÓN</span><br><span style="font-size:${small ? 16 : 22}px;font-weight:400;color:#48405E;">En línea</span></td></tr></table>`;

export function buildRecoveryEmail(code: string): RecoveryEmailContent {
  const safeCode = escapeHtml(code);
  const year = new Date().getFullYear();
  return {
    subject: "Código de recuperación — TRIBUTACIÓN En línea",
    text: `TRIBUTACIÓN En línea\n\nRecuperación de contraseña\nRestablece el acceso a tu cuenta.\n\nPara restablecer tu contraseña, utiliza el siguiente código de recuperación:\n\n${code}\n\nEste código es válido por 5 minutos y solo puede utilizarse una vez.\n\nImportante: No compartas este código con nadie. Si no solicitaste recuperar tu contraseña, puedes ignorar este correo de forma segura.\n\nSistema de gestión tributaria en línea\n© ${year} TRIBUTACIÓN En línea. Todos los derechos reservados.`,
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Recuperación de contraseña — TRIBUTACIÓN En línea</title>
<style>
body,table,td{margin:0;padding:0}table{border-collapse:separate}a{color:#6334C7}
@media only screen and (max-width:480px){
.outer-pad{padding:0 12px 18px!important}.header-pad{padding:26px 12px 24px!important}
.card-pad{padding:28px 20px 24px!important}.title{font-size:27px!important;line-height:33px!important}
.subtitle{font-size:18px!important;line-height:26px!important}.description{font-size:16px!important;line-height:25px!important;padding:16px 0 20px!important;text-wrap:pretty}.desktop-break{display:none!important}.title{text-wrap:balance}
.code{font-size:38px!important;letter-spacing:6px!important;padding:15px 8px 15px 14px!important}
.expiry{font-size:13px!important;line-height:21px!important;padding:8px 10px!important}
.security{padding:16px 14px!important}.footer-brand,.footer-copy{display:block!important;width:auto!important}
.footer-brand{padding:0 0 18px!important}.footer-copy{border-left:0!important;border-top:1px solid #DDD8EB;padding:16px 0 0!important;font-size:14px!important;line-height:21px!important}
}
</style></head><body style="margin:0;padding:0;width:100%;background-color:#EEEDF7;color:#19162F;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">Tu código de recuperación es válido por cinco minutos. No lo compartas.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EEEDF7" style="background-color:#EEEDF7;"><tr><td align="center" class="outer-pad" style="padding:0 24px 24px;">
<!--[if mso]><table role="presentation" width="660" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:660px;">
<tr><td class="header-pad" style="padding:28px 24px 25px;background-image:linear-gradient(to left,#EEEDF7 0%,rgba(238,237,247,0) 20%),radial-gradient(ellipse at 140% 160%,#C5AFE9 0%,#C5AFE9 41%,rgba(197,175,233,0) 44%),radial-gradient(ellipse at 140% 190%,#DDD2F2 0%,#DDD2F2 57%,rgba(221,210,242,0) 60%);">${brand()}</td></tr>
<tr><td bgcolor="#FFFFFF" class="card-pad" style="padding:34px 34px 26px;background-color:#FFFFFF;border:1px solid #E5E0F0;border-radius:15px;box-shadow:0 2px 3px rgba(48,30,90,.12);">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="padding-bottom:12px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="102" bgcolor="#F0E8FC" style="background-color:#F0E8FC;border-radius:23px;"><tr><td align="center" height="86" style="height:86px;color:#6334C7;font-family:'Segoe UI Symbol',Arial,sans-serif;"><span aria-hidden="true" style="font-size:53px;line-height:62px;">&#9993;</span><span aria-hidden="true" style="display:inline-block;vertical-align:bottom;margin-left:-13px;margin-bottom:12px;width:25px;height:25px;line-height:25px;border:3px solid #F0E8FC;border-radius:50%;background-color:#6334C7;color:#FFFFFF;font-size:19px;font-weight:bold;">&#10003;</span></td></tr></table></td></tr>
<tr><td align="center"><h1 class="title" style="margin:0;color:#17142F;font-size:34px;line-height:42px;letter-spacing:-.7px;font-weight:600;">Recuperación de contraseña</h1></td></tr>
<tr><td align="center" class="subtitle" style="padding-top:12px;font-size:21px;line-height:29px;color:#19162F;">Restablece el acceso a tu cuenta.</td></tr>
<tr><td align="center" class="description" style="padding:18px 0 20px;font-size:18px;line-height:26px;color:#19162F;">Para restablecer tu contraseña, utiliza el siguiente<br class="desktop-break"> código de recuperación:</td></tr>
<tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:376px;"><tr><td align="center" bgcolor="#E8DDF9" class="code" style="padding:12px 10px 12px 20px;border-radius:14px;background-color:#E8DDF9;color:#2B0956;font-family:Arial,Helvetica,sans-serif;font-size:54px;line-height:1.2;font-weight:800;letter-spacing:9px;overflow-wrap:anywhere;word-break:break-word;">${safeCode}</td></tr></table></td></tr>
<tr><td align="center" style="padding:17px 0 23px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0EEF7" style="background-color:#F0EEF7;border-radius:30px;"><tr><td class="expiry" style="padding:9px 20px;font-size:16px;line-height:22px;color:#19162F;"><span aria-hidden="true" style="color:#412071;font-size:21px;vertical-align:-1px;">&#9719;</span>&nbsp; Este código es válido por <strong style="font-weight:400;">5 minutos.</strong></td></tr></table></td></tr>
<tr><td class="security" bgcolor="#F4F3F9" style="padding:17px 22px;background-color:#F4F3F9;border-radius:12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="33" valign="top" style="width:33px;color:#6334C7;font-size:24px;line-height:27px;">&#9432;</td><td style="color:#19162F;font-size:16px;line-height:22px;"><strong style="font-size:19px;line-height:26px;">Importante</strong><br><span style="display:inline-block;padding-top:4px;">No compartas este código con nadie. Si no solicitaste recuperar tu contraseña, puedes ignorar este correo de forma segura.</span></td></tr></table></td></tr>
<tr><td style="padding-top:26px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #DCD6E9;"><tr><td style="padding-top:23px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="footer-brand" width="209" valign="middle" style="width:209px;padding:0 18px 0 12px;">${brand(true)}</td><td class="footer-copy" valign="middle" style="border-left:1px solid #C4BDD6;padding-left:22px;font-size:12px;line-height:18px;color:#403853;">Sistema de gestión tributaria en línea<br>© ${year} TRIBUTACIÓN En línea. Todos los derechos reservados.</td></tr></table></td></tr></table></td></tr>
</table></td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`,
  };
}
