export type LegalSection = {
  title: string;
  text: string;
  pending: string;
};

// Texto informativo provisional. Validar los pendientes antes de aprobar una versión definitiva.
// Las descripciones técnicas no acreditan prácticas operativas ni condiciones contractuales.
export const privacy: LegalSection[] = [
  {
    title: 'Objeto, responsable y contacto',
    text: 'Este documento describe las funciones relacionadas con datos personales identificadas en TRIBUTACIÓN En línea, una plataforma tecnológica de gestión tributaria y contable en Ecuador. La identidad del responsable del tratamiento y sus datos de contacto están pendientes de validación; no se atribuye esa condición a ninguna persona o institución.',
    pending: 'Información necesaria para completar el aviso: nombre o razón social, identificación o RUC, domicilio, teléfono y correo del responsable; función de cada interviniente como responsable o encargado y, cuando corresponda, identidad y contacto del delegado de protección de datos.',
  },
  {
    title: 'Datos tratados y procedencia',
    text: 'El formulario de registro solicita cédula o RUC, nombres o razón social, tipo de contribuyente, correo electrónico, teléfono y contraseña. Las funciones de gestión permiten incorporar datos tributarios y contables mediante formularios e importación de archivos. Según el documento utilizado, la información puede referirse al contribuyente y a terceros. También se generan datos técnicos para gestionar sesiones y limitar intentos de acceso y recuperación.',
    pending: 'Validar el inventario completo por función, las categorías de personas cuyos datos se incorporan, la procedencia de información no obtenida del titular y el alcance de los registros técnicos conservados en el entorno operativo.',
  },
  {
    title: 'Finalidades y bases de legitimación',
    text: 'Las funciones verificadas utilizan información para registrar cuentas, comprobar credenciales, recuperar el acceso, identificar al contribuyente y elaborar o consultar documentos y reportes tributarios y contables. La existencia de estas funciones no determina la base jurídica aplicable ni acredita autorización para otros usos.',
    pending: 'Determinar y documentar la base de legitimación de cada tratamiento, sus finalidades, los datos necesarios y opcionales, las consecuencias de no proporcionarlos o de facilitar información inexacta y cualquier finalidad adicional. La lectura de este documento no constituye consentimiento.',
  },
  {
    title: 'Correo electrónico, destinatarios y proveedores',
    text: 'La recuperación de contraseña contempla el envío de un código al correo registrado. El código admite SMTP o Gmail API según la configuración. La integración Gmail API solicita autorización de una cuenta emisora para enviar mensajes mediante el permiso gmail.send; el flujo de recuperación no exige vincular la cuenta Google de cada usuario. La disponibilidad de una integración no confirma su activación en producción.',
    pending: 'Identificar los proveedores efectivamente utilizados para correo, alojamiento y otros servicios, los datos comunicados, destinatarios, finalidades, países de tratamiento y garantías de las comunicaciones o transferencias nacionales e internacionales que correspondan.',
  },
  {
    title: 'Almacenamiento en el navegador y servicios externos',
    text: 'La aplicación utiliza almacenamiento de sesión del navegador para mantener datos de acceso y del contribuyente activo. Algunas funciones de declaraciones y anexos utilizan almacenamiento local para conservar información de trabajo. El cierre de sesión elimina los datos de sesión definidos por la aplicación; esto no implica eliminar todos los datos guardados por otras funciones. La página carga una tipografía desde Google Fonts.',
    pending: 'Completar el inventario de cookies, almacenamiento del navegador y recursos externos activos, sus finalidades, duración y destinatarios. Validar los mecanismos de información y elección que correspondan; no se declara la ausencia de seguimiento sin comprobar el entorno completo.',
  },
  {
    title: 'Conservación y medidas técnicas de seguridad',
    text: 'Las funciones de registro y cambio de contraseña generan hashes mediante bcrypt. La recuperación utiliza códigos con caducidad y límites de intentos; un cambio autorizado invalida las sesiones anteriores mediante una versión de sesión. Estas medidas describen mecanismos del código y no constituyen una certificación ni una garantía absoluta de seguridad. La caducidad de un código no determina el plazo de conservación de los demás datos.',
    pending: 'Establecer los plazos o criterios de conservación por categoría, el procedimiento de eliminación, el tratamiento de respaldos, las medidas operativas de acceso y la gestión de incidentes. Confirmar las exigencias de conservación aplicables antes de fijar plazos.',
  },
  {
    title: 'Derechos, solicitudes y reclamaciones',
    text: 'El tratamiento de datos personales debe analizarse conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador, su Reglamento General y la normativa aplicable. El procedimiento concreto para ejercer derechos y presentar reclamaciones ante el responsable aún requiere validación. La referencia institucional al final de esta página permite consultar el marco normativo; no acredita aprobación de la plataforma.',
    pending: 'Incorporar el canal y procedimiento de acceso, rectificación y actualización, eliminación, oposición, portabilidad y demás derechos aplicables, la verificación de identidad y la atención de reclamos, incluida la información para acudir a la autoridad competente. Precisar cómo retirar el consentimiento cuando sea la base aplicable y si existen perfiles o decisiones automatizadas.',
  },
  {
    title: 'Estado, vigencia y actualización',
    text: 'Esta versión es provisional y distingue las funciones observadas de la información pendiente de validación. No acredita que se hayan completado todos los deberes de información ni sustituye la revisión de las prácticas efectivas de tratamiento.',
    pending: 'Confirmar la versión aprobada, fecha de vigencia, persona o entidad facultada para aprobar el documento y forma de comunicar modificaciones. Completar los datos necesarios antes de presentar la política como definitiva.',
  },
];

export const terms: LegalSection[] = [
  {
    title: 'Identificación y objeto',
    text: 'TRIBUTACIÓN En línea incorpora herramientas para organizar información tributaria y contable en Ecuador. Este texto describe su alcance funcional verificado. La identidad de quien presta el servicio y las condiciones de su contratación están pendientes de validación. Las referencias al SRI corresponden al contexto tributario y no acreditan vinculación oficial, autorización o respaldo institucional.',
    pending: 'Identificar al prestador con nombre o razón social, identificación o RUC y datos de contacto; confirmar la modalidad de prestación y el alcance del servicio ofrecido, sin atribuir titularidad o representación institucional no acreditada.',
  },
  {
    title: 'Acceso, cuentas y representación',
    text: 'La plataforma dispone de registro, inicio de sesión, recuperación de contraseña y controles de acceso según el rol, estado y vigencia de la cuenta. Estas condiciones técnicas no definen por sí mismas una relación contractual ni acreditan que una persona esté autorizada a actuar por otro contribuyente.',
    pending: 'Definir quién puede contratar y utilizar el servicio, requisitos de representación de terceros, administración de cuentas y condiciones y procedimientos de suspensión, cierre y recuperación de acceso.',
  },
  {
    title: 'Funciones y resultados tributarios',
    text: 'Las funciones incluyen carga e importación de información, consulta y elaboración de registros y reportes contables, y exportación de documentos según el módulo utilizado, incluidos archivos Excel, PDF y XML. La generación o descarga de un archivo no constituye por sí sola constancia de presentación, recepción o aprobación por el SRI. El código revisado no acredita una prestación de asesoría profesional.',
    pending: 'Validar las funciones incluidas en la oferta, el alcance de la revisión de datos y resultados, cualquier servicio profesional adicional y, si se ofrece presentación ante una entidad, el procedimiento y la evidencia que la acreditan.',
  },
  {
    title: 'Información aportada y uso de documentos',
    text: 'Los cálculos, registros y reportes se elaboran a partir de la información incorporada y de las reglas implementadas. Las validaciones técnicas disponibles no acreditan por sí solas la autenticidad, integridad o corrección tributaria de los documentos de origen. El tratamiento de datos personales se aborda en la Política de privacidad, también pendiente de validación.',
    pending: 'Definir las condiciones de uso de información propia y de terceros, permisos para aportar documentos y procedimientos de revisión y corrección, así como las responsabilidades que se acuerden sin presumir su aceptación.',
  },
  {
    title: 'Condiciones comerciales, disponibilidad y soporte',
    text: 'Las funciones existentes no permiten deducir precios, gratuidad, duración contractual, renovaciones ni derechos de reembolso. Los controles técnicos de vigencia de cuentas tampoco acreditan una política comercial. Este documento no ofrece un nivel de disponibilidad ni un plazo de respuesta de soporte.',
    pending: 'Confirmar si el servicio es gratuito o de pago y, según corresponda, planes, tarifas, impuestos, facturación, duración, renovaciones, cancelaciones y reembolsos. Precisar mantenimiento, disponibilidad ofrecida y canales y horarios de soporte.',
  },
  {
    title: 'Propiedad intelectual y finalización del servicio',
    text: 'La presencia de software, marcas o contenidos en la plataforma no permite atribuir su propiedad a una persona, universidad o institución. Las opciones de exportación disponibles no equivalen a un procedimiento completo de devolución o eliminación de información al finalizar una relación de servicio.',
    pending: 'Acreditar titularidad o autorizaciones sobre software, signos y contenidos; definir los permisos de uso y las condiciones aplicables a documentos aportados. Determinar cómo se solicita y entrega la información al terminar el servicio y cómo se coordina su conservación o eliminación.',
  },
  {
    title: 'Responsabilidades y resolución de controversias',
    text: 'La distribución de responsabilidades y el procedimiento de resolución de controversias requieren definición y revisión conforme a la normativa ecuatoriana aplicable. Este texto provisional no incorpora garantías de resultados, exenciones de responsabilidad, indemnizaciones, renuncias a derechos ni acuerdos de arbitraje.',
    pending: 'Validar las responsabilidades de cada parte, el canal y procedimiento de reclamos, los mecanismos de resolución y las disposiciones contractuales aplicables, respetando los derechos que no puedan ser objeto de renuncia.',
  },
  {
    title: 'Aceptación, vigencia y modificaciones',
    text: 'Esta página es informativa y no incorpora un mecanismo de aceptación de condiciones. Su consulta no se presenta como aceptación contractual. Los apartados pendientes deben completarse y aprobarse antes de utilizar el documento como condiciones definitivas del servicio.',
    pending: 'Confirmar versión, fecha de vigencia, quién está facultado para aprobar las condiciones, mecanismo de aceptación y forma de comunicar modificaciones, así como su relación con acuerdos existentes cuando los haya.',
  },
];
