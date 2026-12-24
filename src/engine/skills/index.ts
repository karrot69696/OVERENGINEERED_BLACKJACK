import type { Skill } from '../skill.ts';
import type { SkillId } from '../table.ts';
import { beLai } from './be-lai.ts';
import { hackNao } from './hack-nao.ts';
import { latKeo } from './lat-keo.ts';
import { quayXe } from './quay-xe.ts';
import { traHang } from './tra-hang.ts';

export const SKILLS: Record<SkillId, Skill> = { traHang, hackNao, latKeo, quayXe, beLai };
