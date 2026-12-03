export const metadata = { title: "Jeu responsable" };

export default function Responsible() {
  return (
    <article className="mx-auto max-w-3xl space-y-4 text-sm leading-relaxed text-zinc-300">
      <h1 className="text-3xl font-black text-white">Jeu responsable</h1>
      <p>Jouer doit rester un plaisir. Ne mise jamais plus que ce que tu peux te permettre de perdre, et ne cherche pas à « te refaire » après une défaite.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Fixe-toi un budget et une durée de jeu avant de commencer.</li>
        <li>Fais des pauses régulières.</li>
        <li>Si le jeu devient une source de stress ou de problèmes financiers, arrête et parles-en.</li>
      </ul>
      <p>En France : <strong>Joueurs Info Service — 09 74 75 13 13</strong> (appel non surtaxé, 7j/7).</p>
      <p>Tu peux demander la fermeture ou la suspension de ton compte à tout moment auprès du support.</p>
    </article>
  );
}
