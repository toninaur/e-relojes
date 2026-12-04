// Textos propios de cada marca y categoría, debajo de los productos en el
// catálogo (/catalogo?marca=… y /catalogo?categoria=…). Son lo que Google lee
// para entender de qué trata cada página y mostrarla en búsquedas como
// "relojes Casio Paraguay"; sin texto, la página es solo una grilla de fotos.
//
// Solo datos conocidos de cada marca y del local. No prometer garantías,
// representación oficial ni precios: eso lo confirma el local. Se agregan por
// el handle de la marca o la categoría (el que va en la URL); una que no esté
// acá se muestra sin texto.

export interface SeoText {
  title: string
  paragraphs: string[]
}

const local =
  'Los ves en nuestro local de Asunción (barrio Mburicao) o los pedís online, con envíos a todo Paraguay. Si tenés dudas sobre un modelo, escribinos por WhatsApp.'

export const brandTexts: Record<string, SeoText> = {
  casio: {
    title: 'Relojes Casio en Paraguay',
    paragraphs: [
      'Casio es la marca japonesa de relojes digitales y analógicos más conocida del mundo: resistentes, precisos y a precios accesibles. Desde el clásico F-91W y los Vintage dorados hasta los analógicos de acero para todos los días, hay un Casio para cada estilo.',
      'Para modelos deportivos y de alta resistencia mirá también Casio G-Shock, y para cronógrafos de acero con estilo de automovilismo, Casio Edifice. ' + local,
    ],
  },
  'casio-g-shock': {
    title: 'Relojes Casio G-Shock en Paraguay',
    paragraphs: [
      'G-Shock es la línea de Casio pensada para aguantar golpes, agua y uso intenso. Nació en 1983 con la idea de un reloj que no se rompiera al caer, y hoy es un ícono: digitales, analógico-digitales y modelos como el GA-2100 de caja octogonal.',
      'Son ideales para deporte, trabajo al aire libre o para quien quiere un reloj que dure años. ' + local,
    ],
  },
  'casio-edifice': {
    title: 'Relojes Casio Edifice en Paraguay',
    paragraphs: [
      'Edifice es la línea de Casio inspirada en el automovilismo: cronógrafos con caja y malla de acero, diales con detalle y un look elegante y deportivo a la vez. Algunos modelos tienen conexión Bluetooth con el celular.',
      'Un reloj de vestir con carácter, a un precio mucho más accesible que las marcas suizas. ' + local,
    ],
  },
  tissot: {
    title: 'Relojes Tissot en Paraguay',
    paragraphs: [
      'Tissot es una marca suiza fundada en 1853 en Le Locle. Combina la tradición relojera suiza con diseños actuales, como el PRX de líneas setenteras, el buceador Seastar o el clásico Le Locle automático.',
      'Es la puerta de entrada ideal a la relojería suiza, para uso diario o para regalar. ' + local,
    ],
  },
  seiko: {
    title: 'Relojes Seiko en Paraguay',
    paragraphs: [
      'Seiko es una de las grandes marcas japonesas, con más de un siglo de historia y famosa por sus relojes automáticos. La línea Seiko 5 Sports es un clásico: mecánica confiable, buena resistencia al agua y estilos que van del buceador al GMT.',
      'Si buscás tu primer reloj automático, Seiko es de las opciones con mejor relación precio y calidad. ' + local,
    ],
  },
  citizen: {
    title: 'Relojes Citizen en Paraguay',
    paragraphs: [
      'Citizen es una marca japonesa conocida por su tecnología Eco-Drive: relojes que se cargan con cualquier luz, natural o artificial, y no necesitan cambio de pila. Hay modelos de vestir, deportivos y buceadores.',
      local,
    ],
  },
  invicta: {
    title: 'Relojes Invicta en Paraguay',
    paragraphs: [
      'Invicta es una marca de origen suizo, de 1837, hoy con sede en Estados Unidos. Es conocida por relojes grandes y llamativos, y sobre todo por la línea Pro Diver, inspirada en los relojes de buceo clásicos.',
      local,
    ],
  },
  skmei: {
    title: 'Relojes Skmei en Paraguay',
    paragraphs: [
      'Skmei hace relojes digitales y deportivos a precios muy accesibles: cronómetro, alarma, luz y resistencia al agua en modelos para hombre, mujer y chicos.',
      'Una buena opción para entrenar, para el día a día o como primer reloj. ' + local,
    ],
  },
  curren: {
    title: 'Relojes Curren en Paraguay',
    paragraphs: [
      'Curren tiene relojes analógicos y cronógrafos de estilo elegante con malla de acero o de cuero, a precios accesibles. Son una alternativa económica para quien quiere un reloj de vestir con buena presencia.',
      local,
    ],
  },
  nautica: {
    title: 'Relojes y ropa Nautica en Paraguay',
    paragraphs: [
      'Nautica es una marca estadounidense de estilo náutico: relojes deportivos con colores marinos, cronógrafos y ropa casual.',
      local,
    ],
  },
  timex: {
    title: 'Relojes Timex en Paraguay',
    paragraphs: [
      'Timex es una marca estadounidense con más de 150 años de historia. Es conocida por relojes simples y confiables, con la luz Indiglo, y modelos clásicos como el Weekender y el Marlin.',
      local,
    ],
  },
  qyq: {
    title: 'Relojes Q&Q en Paraguay',
    paragraphs: [
      'Q&Q es una marca japonesa del grupo Citizen, con relojes analógicos y digitales simples, livianos y económicos, para uso diario.',
      local,
    ],
  },
  'michael-kors': {
    title: 'Relojes y accesorios Michael Kors en Paraguay',
    paragraphs: [
      'Michael Kors es una marca de moda estadounidense. Sus relojes, de acero dorado, rosado o plateado y muchas veces con cristales, son de los más elegidos para regalar.',
      local,
    ],
  },
  fossil: {
    title: 'Relojes Fossil en Paraguay',
    paragraphs: [
      'Fossil es una marca estadounidense de relojes y accesorios con estilo vintage y casual: cronógrafos, mallas de cuero y diseños para hombre y mujer.',
      local,
    ],
  },
  'emporio-armani': {
    title: 'Relojes Emporio Armani en Paraguay',
    paragraphs: [
      'Emporio Armani es la línea de la casa italiana Armani. Sus relojes son elegantes y minimalistas, con cronógrafos y modelos de vestir para hombre y mujer.',
      local,
    ],
  },
  'armani-exchange': {
    title: 'Relojes Armani Exchange en Paraguay',
    paragraphs: [
      'Armani Exchange es la línea más urbana y juvenil de Armani: relojes con diseños modernos, colores en negro y dorado y modelos unisex.',
      local,
    ],
  },
  'tommy-hilfiger': {
    title: 'Relojes y ropa Tommy Hilfiger en Paraguay',
    paragraphs: [
      'Tommy Hilfiger es una marca estadounidense de estilo clásico y deportivo, con los colores de su bandera. Tenemos relojes, ropa y accesorios.',
      local,
    ],
  },
  guess: {
    title: 'Relojes y lentes Guess en Paraguay',
    paragraphs: ['Guess es una marca de moda estadounidense con relojes, lentes y accesorios de estilo llamativo y femenino.', local],
  },
  'ray-ban': {
    title: 'Lentes de sol Ray-Ban en Paraguay',
    paragraphs: [
      'Ray-Ban es la marca de lentes de sol más famosa del mundo, creadora de modelos clásicos como el Aviator, el Wayfarer y el Clubmaster.',
      local,
    ],
  },
  lacoste: {
    title: 'Lentes y relojes Lacoste en Paraguay',
    paragraphs: ['Lacoste es la marca francesa del cocodrilo, de estilo deportivo y elegante. Tenemos lentes de sol y relojes.', local],
  },
  swarovski: {
    title: 'Joyas Swarovski en Paraguay',
    paragraphs: [
      'Swarovski es la marca austríaca de cristales, fundada en 1895. Collares, aros, pulseras y broches que brillan, ideales para regalar.',
      local,
    ],
  },
  'calvin-klein': {
    title: 'Calvin Klein en Paraguay',
    paragraphs: ['Calvin Klein es una marca estadounidense de estilo minimalista. Tenemos lentes de sol, ropa y accesorios.', local],
  },
  armaf: {
    title: 'Perfumes Armaf en Paraguay',
    paragraphs: [
      'Armaf es una marca de perfumes de Emiratos Árabes, conocida por fragancias intensas y duraderas como la línea Club de Nuit, a precios accesibles. También los tenemos en decants para probarlos.',
      local,
    ],
  },
  afnan: {
    title: 'Perfumes Afnan en Paraguay',
    paragraphs: [
      'Afnan es una casa de perfumes de Dubái. Su 9PM es uno de los perfumes árabes más buscados. También en decants, para probarlo antes de comprar el frasco.',
      local,
    ],
  },
  lattafa: {
    title: 'Perfumes Lattafa en Paraguay',
    paragraphs: ['Lattafa es una casa de perfumes árabe, de Emiratos, con fragancias dulces e intensas muy buscadas. También en decants.', local],
  },
  'paco-rabanne': {
    title: 'Perfumes Paco Rabanne en Paraguay',
    paragraphs: [
      'Perfumes de diseñador de Paco Rabanne, como 1 Million e Invictus. En frasco o en decants de 3, 5 o 10 ml para probarlos.',
      local,
    ],
  },
}

export const categoryTexts: Record<string, SeoText> = {
  caballeros: {
    title: 'Relojes de hombre en Paraguay',
    paragraphs: [
      'Relojes para caballeros de todas las marcas y estilos: automáticos, cronógrafos, deportivos y de vestir, con malla de acero, cuero o silicona. Tissot, Seiko, Citizen, Casio, Invicta y opciones económicas como Curren y Skmei.',
      'Filtrá por marca, color, malla o precio para encontrar el tuyo. ' + local,
    ],
  },
  damas: {
    title: 'Relojes de mujer en Paraguay',
    paragraphs: [
      'Relojes para damas: dorados, rosados y plateados, con cristales, de vestir o deportivos. Michael Kors, Fossil, Guess, Casio, Tissot y más.',
      'Un reloj es de los regalos más lindos para hacer. ' + local,
    ],
  },
  casio: {
    title: 'Relojes Casio, G-Shock y Edifice en Paraguay',
    paragraphs: [
      'Todo Casio en un solo lugar: los clásicos digitales y Vintage, los analógicos de acero, la línea deportiva G-Shock, los cronógrafos Edifice y Baby-G para mujer.',
      local,
    ],
  },
  perfumes: {
    title: 'Perfumes y decants en Paraguay',
    paragraphs: [
      'Perfumes árabes como Afnan, Armaf, Lattafa y Al Haramain, y de diseñador como Paco Rabanne, Jean Paul Gaultier, Armani y Valentino.',
      'Un decant es una porción del perfume original en un frasco chico de 3, 5 o 10 ml: ideal para probar una fragancia antes de comprar el frasco, o para llevar en la cartera. ' + local,
    ],
  },
  'lentes-de-sol': {
    title: 'Lentes de sol en Paraguay',
    paragraphs: ['Lentes de sol de Ray-Ban, Lacoste, Calvin Klein, Polaroid, Carrera, Guess y más, para hombre y mujer.', local],
  },
  'joyas-y-pulseras': {
    title: 'Joyas y pulseras en Paraguay',
    paragraphs: ['Joyas Swarovski y Michael Kors: collares, aros, pulseras y brazaletes para regalar o regalarte.', local],
  },
  'bolsos-y-billeteras': {
    title: 'Bolsos, carteras y billeteras en Paraguay',
    paragraphs: ['Mochilas y carteras Fiore, billeteras, cintos y necessaires de marca, para hombre y mujer.', local],
  },
  'organizadores-y-accesorios': {
    title: 'Organizadores y accesorios para relojes',
    paragraphs: [
      'Cajas organizadoras para relojes y anteojos, mallas de repuesto, herramientas y botellas térmicas Spartan.',
      local,
    ],
  },
  ropa: {
    title: 'Ropa de marca en Paraguay',
    paragraphs: ['Remeras, corbatas y ropa interior de Tommy Hilfiger, Nautica, Calvin Klein y otras marcas.', local],
  },
}
