// Fil d'exécution séparé pour l'IA locale : le modèle calcule ici, hors de l'interface.
// En cas d'échec de la carte graphique ou de changement de modèle, ce fil est simplement arrêté
// et recréé, ce qui libère entièrement la mémoire graphique.
import { WebWorkerMLCEngineHandler } from '../vendor/web-llm.js';

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (msg) => handler.onmessage(msg);
