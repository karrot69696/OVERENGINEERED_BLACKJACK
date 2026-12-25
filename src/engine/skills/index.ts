import type { Skill } from '../skill.ts';
import type { Disguise, SkillId, TableSeat } from '../table.ts';
import { anhEm } from './anh-em.ts';
import { batBai } from './bat-bai.ts';
import { beLai } from './be-lai.ts';
import { bienHinh } from './bien-hinh.ts';
import { chemDau } from './chem-dau.ts';
import { chiemHuu } from './chiem-huu.ts';
import { choVay } from './cho-vay.ts';
import { daoLua } from './dao-lua.ts';
import { gatGio } from './gat-gio.ts';
import { hackNao } from './hack-nao.ts';
import { khoMau } from './kho-mau.ts';
import { latKeo } from './lat-keo.ts';
import { liDon } from './li-don.ts';
import { quayXe } from './quay-xe.ts';
import { quyNhap } from './quy-nhap.ts';
import { suyLuan } from './suy-luan.ts';
import { tienTri } from './tien-tri.ts';
import { traHang } from './tra-hang.ts';
import { xoaSo } from './xoa-so.ts';

export const SKILLS: Record<SkillId, Skill> = {
  traHang, hackNao, latKeo, quayXe, beLai, gatGio, choVay, daoLua, batBai, liDon, anhEm,
  chiemHuu, quyNhap, xoaSo, bienHinh, khoMau, chemDau, suyLuan, tienTri,
};

/**
 * The skill somebody can use in their turn. In disguise that is the false one, if it can do anything
 * for free: saving a hand is, and the whole table sees it, so never saving would show.
 */
export function onHand({ skill, uses, disguise }: TableSeat): { skill: SkillId; uses: number; worn: Disguise | null } {
  const worn = disguise && SKILLS[disguise.skill].active?.cost ? disguise : null;
  return worn ? { ...worn, worn } : { skill, uses, worn };
}
