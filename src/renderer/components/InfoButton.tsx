// The ⓘ next to each part of the playbook: what it is, what it is for and an example, for someone new.
import { useState } from 'react';
import { Info } from 'lucide-react';
import { Modal } from './ui';

export interface InfoText { title: string; what: string; why: string; example: string }

export const INFO = {
  playbook: { title: 'El playbook', what: 'Es el manual con el que Claude hace tus videos: qué reglas sigue, cómo cuenta cada tipo de video y cómo es tu marca.', why: 'Hace que todos los videos salgan con la misma calidad y con tu identidad, sin explicarlo cada vez.', example: 'Si el manual dice «nunca prometas cifras», ningún guion las promete.' },
  general: { title: 'Reglas generales', what: 'Las reglas que valen siempre, para todos los videos y en todos los pasos.', why: 'Cuidan lo que nunca debe fallar: la marca, lo que se puede afirmar y dónde va el texto en la pantalla.', example: '«Los subtítulos no se tapan con los botones de TikTok».' },
  steps: { title: 'Reglas por paso', what: 'Un video se hace en siete pasos. Cada uno recibe las reglas generales y, además, las suyas.', why: 'Claude lee en cada momento solo lo que necesita, y así se equivoca menos.', example: 'Al escribir el guion lee cómo se arma un gancho; al montar, cómo se mezcla la música.' },
  formats: { title: 'Formatos', what: 'El tipo de video: qué cuenta y en qué orden.', why: 'Un consejo, un ranking y un caso de negocio no se cuentan igual. El formato cambia la estructura del guion.', example: 'Un Ranking va del puesto tres al uno y termina con una pregunta.' },
  styles: { title: 'Estilos', what: 'Cómo se ve el video: dibujo, 3D, papel recortado, pizarra…', why: 'La misma historia puede tener otra apariencia sin cambiar lo que cuenta. Vienen con AdFlow, para cualquier marca.', example: 'Un Informativo puede verse como una clase en pizarra o como un mundo de cubos.' },
  prep: { title: 'Preparación', what: 'Eliges de qué trata el video y con qué servicios se hace.', why: 'Es la información de partida: Claude no puede afirmar nada que no esté aquí.', example: 'Una panadería que pierde pedidos porque nadie contesta el teléfono.' },
  script: { title: 'Guion', what: 'Claude escribe las escenas, lo que dice el narrador y cómo se pasa de una a otra.', why: 'De aquí sale todo lo demás. Lo revisas y lo apruebas antes de seguir.', example: 'Escena 1: el teléfono suena y nadie contesta. «Otra vez perdiste un pedido».' },
  images: { title: 'Imágenes', what: 'Se crea una imagen para cada escena que la necesita.', why: 'Son el fondo de las escenas y el primer cuadro de los clips.', example: 'La panadera con las manos en la masa y el teléfono sonando al lado.' },
  videos: { title: 'Videos', what: 'Las escenas que necesitan movimiento real se convierten en clips cortos.', why: 'El inicio debe tener acción para que la gente no siga de largo.', example: 'La panadera voltea a ver el teléfono justo cuando deja de sonar.' },
  voice: { title: 'Voz del narrador', what: 'Se graba la narración con la voz que elijas.', why: 'Marca el tiempo de cada escena y de los subtítulos.', example: 'Si una frase dura tres segundos, su escena dura tres segundos.' },
  render: { title: 'Render final', what: 'Se junta todo: imágenes, clips, animaciones, voz, música y subtítulos.', why: 'Es el video terminado, en vertical y en el tamaño para el feed.', example: 'Un archivo 9:16 para Reels y TikTok y otro 4:5 para el feed.' },
  publish: { title: 'Entrega', what: 'Los textos para cada red y las miniaturas.', why: 'Deja el video listo para publicar.', example: 'Un texto corto para TikTok y otro más largo para LinkedIn.' },
  informativo: { title: 'Informativo', what: 'Explica un concepto con palabras simples y una comparación cotidiana.', why: 'Para enseñar algo de tu rubro y ganar confianza, sin vender.', example: '«¿Qué es la masa madre?», explicado como una mascota que hay que alimentar.' },
  ranking: { title: 'Ranking', what: 'Un top 3 que va del tercero al primero.', why: 'La gente se queda para ver cuál es el número uno.', example: 'Tres errores al regar tus plantas.' },
  presentador: { title: 'Presentador', what: 'Una persona le habla a la cámara mientras se ve lo que explica.', why: 'Crea cercanía: siempre la misma cara y la misma voz.', example: 'El presentador muestra en 25 segundos cómo se reserva una cita.' },
  reto: { title: 'Reto', what: 'Una demostración real puesta a prueba.', why: 'Convence porque se ve funcionar.', example: '«¿Podrá responder a diez clientes a la vez?»' },
  name: { title: 'Nombre', what: 'Cómo se llama tu marca.', why: 'Aparece al final del video y en las miniaturas. Sin nombre, el video no menciona ninguna empresa.', example: 'Panadería Aurora' },
  logo: { title: 'Logo', what: 'La imagen de tu marca, mejor en PNG con fondo transparente.', why: 'Sale en la escena final y en las miniaturas. Sin logo se usa el nombre, y Claude nunca inventa uno.', example: 'Tu logo en blanco o en colores claros se lee mejor: la escena final es oscura.' },
  mascot: { title: 'Mascota', what: 'Un personaje que representa a tu marca.', why: 'Hace que te reconozcan de un video a otro. Sin mascota, los videos no llevan ninguna.', example: 'Un panecillo con gorro de chef que saluda.' },
  colors: { title: 'Colores', what: 'El color principal y el de acento.', why: 'El principal tiñe los fondos; el de acento resalta la palabra que se está diciendo y lo importante.', example: 'Marrón de fondo y amarillo para resaltar.' },
  web: { title: 'Página web', what: 'La dirección a la que quieres llevar a la gente.', why: 'Sale al final del video y en los textos de las redes. Sin web, el cierre invita a comentar o a escribir.', example: 'panaderiaaurora.com' },
  phrase: { title: 'Frase de cierre', what: 'La frase con la que terminan todos tus videos.', why: 'La repetición hace que te recuerden. Sin frase, Claude escribe una distinta para cada video.', example: '«Pan recién hecho, todos los días».' },
  about: { title: 'Qué haces', what: 'Una o dos frases sobre lo que ofreces y a quién.', why: 'Claude lo usa para proponer temas y no salirse de lo que haces.', example: 'Pan artesanal y desayunos para llevar, para familias del barrio.' },
  rules: { title: 'Reglas propias', what: 'Lo que tus videos siempre deben cumplir o evitar.', why: 'Mandan sobre las reglas del playbook base.', example: 'Tratar de «usted». No mencionar precios. No mostrar alcohol.' },
} satisfies Record<string, InfoText>;
export type InfoId = keyof typeof INFO;

/** A round ⓘ that opens the explanation. Nothing when there is none for that id. */
export function InfoButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const info: InfoText | undefined = INFO[id as InfoId];
  if (!info) return null;
  return (
    <>
      <button type="button" aria-label={`Qué es: ${info.title}`} title="¿Qué es esto?" onClick={() => setOpen(true)} className="no-drag inline-grid size-6 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-brand/15 hover:text-ink">
        <Info className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <Modal title={info.title} icon={<Info className="size-4" />} maxWidth={520} onClose={() => setOpen(false)}>
          <dl className="space-y-4 text-[13.5px] leading-relaxed">
            {([['Qué es', info.what], ['Para qué sirve', info.why], ['Ejemplo', info.example]] as const).map(([k, v]) => (
              <div key={k}>
                <dt className="text-[12px] font-semibold text-brand-2">{k}</dt>
                <dd className="mt-0.5 text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </>
  );
}
