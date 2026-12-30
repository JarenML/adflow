// Registry of episode sources: the team admin («Producción de redes») and the list on this computer that goes
// with one's own playbook.
// Adding another (a sheet, Notion…) means writing a new EpisodeSource and listing it here.
import type { EpisodeSourceInfo } from '@shared/types';
import type { NewEpisodeInput } from '@shared/api';
import { loadSettings } from '../store';
import { createLocalEpisode, localBusinessTypes, localSource, suggestLocalEpisode } from './local';
import { createTeamEpisode, suggestTeamEpisode, teamAdminSource, teamBusinessTypes } from './teamAdmin';
import type { EpisodeSource } from './types';

export const SOURCES: EpisodeSource[] = [teamAdminSource, localSource];

// «Nuevo episodio», where the source in use keeps them.
const local = () => loadSettings().episodeSource === 'local';
export const businessTypes = async () => (local() ? localBusinessTypes() : teamBusinessTypes());
export const suggestEpisode = (businessType: string, idea: string, format?: string) => (local() ? suggestLocalEpisode : suggestTeamEpisode)(businessType, idea, format);
export const createEpisode = async (input: NewEpisodeInput) => (local() ? createLocalEpisode(input) : createTeamEpisode(input));

export function getSource(id: string): EpisodeSource {
  return SOURCES.find((x) => x.id === id && x.implemented) ?? teamAdminSource;
}

export function sourceInfos(): EpisodeSourceInfo[] {
  return SOURCES.map(({ id, name, description, implemented, shared }) => ({ id, name, description, implemented, shared }));
}
