export const GROUPS = [
  { id: 'quality', label: '품질·메타', color: '#9ab9ed' },
  { id: 'style', label: '스타일', color: '#c9aff0' },
  { id: 'comp', label: '구도', color: '#8bc7e6' },
  { id: 'pose', label: '포즈·행동', color: '#90d7b3' },
  { id: 'identity', label: '캐릭터 정체성', color: '#e9b797' },
  { id: 'body', label: '체형·신체', color: '#d3c594' },
  { id: 'hair', label: '얼굴·머리·눈', color: '#c3d595' },
  { id: 'expr', label: '표정', color: '#e2a4b9' },
  { id: 'costume', label: '의상·소품', color: '#b5b5ef' },
  { id: 'bg', label: '배경·조명', color: '#8dcfc9' },
  { id: 'unc', label: '미분류', color: '#a6b5be' },
] as const;

export type GroupId = (typeof GROUPS)[number]['id'];
export const groupLabel = (id: GroupId) => GROUPS.find((group) => group.id === id)!.label;
export const isGroupId = (id: string): id is GroupId => GROUPS.some((group) => group.id === id);
