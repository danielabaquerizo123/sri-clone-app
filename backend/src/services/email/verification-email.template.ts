import { brand, escapeHtml } from "./recovery-email.template";

export type VerificationEmailContent = {
  subject: string;
  text: string;
  html: string;
};

export function buildVerificationEmail(
  razonSocial: string,
  verificationUrl: string
): VerificationEmailContent {
  const safeName = escapeHtml(razonSocial);
  const safeUrl = escapeHtml(verificationUrl);
  const year = new Date().getFullYear();
  return {
    subject: "Verifica tu correo electrónico — TRIBUTACIÓN En línea",
    text: `TRIBUTACIÓN En línea\n\nVerificación de correo\nHola ${razonSocial}.\n\nConfirma tu correo electrónico para activar tu cuenta. Copia y abre este enlace en tu navegador:\n\n${verificationUrl}\n\nEl enlace es válido por 24 horas y solo puede utilizarse una vez.\n\nImportante: Si no solicitaste este registro, puedes ignorar este correo de forma segura.\n\nSistema de gestión tributaria en línea\n© ${year} TRIBUTACIÓN En línea. Todos los derechos reservados.`,
    html: `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Verificación de correo — TRIBUTACIÓN En línea</title>
<style>
body,table,td{margin:0;padding:0}table{border-collapse:separate}a{color:#6334C7}
@media only screen and (max-width:480px){
.outer-pad{padding:0 12px 18px!important}.header-pad{padding:26px 12px 24px!important}
.card-pad{padding:28px 20px 24px!important}.title{font-size:27px!important;line-height:33px!important}
.subtitle{font-size:18px!important;line-height:26px!important}.description{font-size:16px!important;line-height:25px!important;padding:16px 0 20px!important;text-wrap:pretty}.desktop-break{display:none!important}.title{text-wrap:balance}
.verify-btn{display:block!important;padding:15px 18px!important;font-size:17px!important}
.expiry{font-size:13px!important;line-height:21px!important;padding:8px 10px!important}
.security{padding:16px 14px!important}.footer-brand,.footer-copy{display:block!important;width:auto!important}
.footer-brand{padding:0 0 18px!important}.footer-copy{border-left:0!important;border-top:1px solid #DDD8EB;padding:16px 0 0!important;font-size:14px!important;line-height:21px!important}
}
</style></head><body style="margin:0;padding:0;width:100%;background-color:#EEEDF7;color:#19162F;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">Confirma tu correo electrónico para activar tu cuenta. El enlace vence en 24 horas.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EEEDF7" style="background-color:#EEEDF7;"><tr><td align="center" class="outer-pad" style="padding:0 24px 24px;">
<!--[if mso]><table role="presentation" width="660" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:660px;">
<tr><td class="header-pad" style="padding:28px 24px 25px;background-image:linear-gradient(to left,#EEEDF7 0%,rgba(238,237,247,0) 20%),radial-gradient(ellipse at 140% 160%,#C5AFE9 0%,#C5AFE9 41%,rgba(197,175,233,0) 44%),radial-gradient(ellipse at 140% 190%,#DDD2F2 0%,#DDD2F2 57%,rgba(221,210,242,0) 60%);">${brand()}</td></tr>
<tr><td bgcolor="#FFFFFF" class="card-pad" style="padding:34px 34px 26px;background-color:#FFFFFF;border:1px solid #E5E0F0;border-radius:15px;box-shadow:0 2px 3px rgba(48,30,90,.12);">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="padding-bottom:12px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="102" bgcolor="#F0E8FC" style="background-color:#F0E8FC;border-radius:23px;"><tr><td align="center" height="86" style="height:86px;color:#6334C7;font-family:'Segoe UI Symbol',Arial,sans-serif;"><span aria-hidden="true" style="font-size:53px;line-height:62px;">&#9993;</span><span aria-hidden="true" style="display:inline-block;vertical-align:bottom;margin-left:-13px;margin-bottom:12px;width:25px;height:25px;line-height:25px;border:3px solid #F0E8FC;border-radius:50%;background-color:#6334C7;color:#FFFFFF;font-size:19px;font-weight:bold;">&#10003;</span></td></tr></table></td></tr>
<tr><td align="center"><h1 class="title" style="margin:0;color:#17142F;font-size:34px;line-height:42px;letter-spacing:-.7px;font-weight:600;">Verificación de correo</h1></td></tr>
<tr><td align="center" class="subtitle" style="padding-top:12px;font-size:21px;line-height:29px;color:#19162F;">Hola ${safeName}.</td></tr>
<tr><td align="center" class="description" style="padding:18px 0 20px;font-size:18px;line-height:26px;color:#19162F;">Confirma tu correo electrónico para activar tu cuenta.<br class="desktop-break"> Pulsa el botón o copia el enlace en tu navegador:</td></tr>
<tr><td align="center" style="padding:0 0 20px;"><a class="verify-btn" href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#7C2FF0;background-image:linear-gradient(105deg,#7828ef,#9951fc);color:#FFFFFF;padding:15px 28px;border-radius:12px;font-size:18px;font-weight:bold;text-align:center;text-decoration:none;box-shadow:0 8px 20px rgba(97,36,205,.24);">Verificar correo</a></td></tr>
<tr><td align="center" style="padding:0 4px 18px;font-size:14px;line-height:21px;color:#403853;overflow-wrap:anywhere;word-break:break-word;"><a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#6334C7;text-decoration:underline;overflow-wrap:anywhere;word-break:break-word;">${safeUrl}</a></td></tr>
<tr><td align="center" style="padding:17px 0 23px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0EEF7" style="background-color:#F0EEF7;border-radius:30px;"><tr><td class="expiry" style="padding:9px 20px;font-size:16px;line-height:22px;color:#19162F;"><span aria-hidden="true" style="color:#412071;font-size:21px;vertical-align:-1px;">&#9719;</span>&nbsp; Este enlace es válido por <strong style="font-weight:400;">24 horas.</strong></td></tr></table></td></tr>
<tr><td class="security" bgcolor="#F4F3F9" style="padding:17px 22px;background-color:#F4F3F9;border-radius:12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="33" valign="top" style="width:33px;color:#6334C7;font-size:24px;line-height:27px;">&#9432;</td><td style="color:#19162F;font-size:16px;line-height:22px;"><strong style="font-size:19px;line-height:26px;">Importante</strong><br><span style="display:inline-block;padding-top:4px;">Si no solicitaste este registro, puedes ignorar este correo de forma segura.</span></td></tr></table></td></tr>
<tr style="padding-top:26px;"><td style="padding-top:26px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #DCD6E9;"><tr><td style="padding-top:23px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="footer-brand" width="209" valign="middle" style="width:209px;padding:0 18px 0 12px;">${brand(true)}</td><td class="footer-copy" valign="middle" style="border-left:1px solid #C4BDD6;padding-left:22px;font-size:12px;line-height:18px;color:#403853;">Sistema de gestión tributaria en línea<br>© ${year} TRIBUTACIÓN En línea. Todos los derechos reservados.</td></tr></table></td></tr></table></td></tr>
</table></td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`,
  };
}
