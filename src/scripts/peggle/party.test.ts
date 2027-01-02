import { expect, it } from 'vitest';
import { createBoardState, stepBoard, fireVolley, simulateTrajectory } from './sim/physics';
import { ARCHETYPES, generateBoard } from './sim/generator';
import { createRoguelikeRun, recordStageFail } from './sim/run';
import { packTurn, settleTurn } from './net/settle';
import { MASTER_LIST } from './data/masters';
import { DT } from './sim/types';

const spec = generateBoard({seed: 98112, stage: 1, archetype: 'pour-over'});
it('awards the match even if both friends run out of marbles', () => {
  const b = createBoardState(spec, 'local-duel', ['monkey','toucan'], []);
  b.clearStats = { ace:false,fullClear:false, winner:1, totalScore:900, ballsBonus:0 };
  const run = createRoguelikeRun(1, 'local-duel', ['monkey','toucan']);
  const first = recordStageFail(run,b);
  expect(first.wins).toEqual([0,1]);
  expect(recordStageFail(first,b).phase).toBe('match-result');
  b.clearStats.winner = 'draw';
  expect(recordStageFail(first,b).wins).toEqual([0,1]);
});
it('waits for the relay and recovers a guest whose shot diverged', () => {
  for (const count of [2,3,4]) {
    const make = () => createBoardState(spec,'online-duel',MASTER_LIST.slice(0,count).map(m => m.id),[]);
    const host = make(), guest = make();
    host.cannons.forEach(c => c.locked = true);
    stepBoard(host,DT);
    expect(host.phase).toBe('aiming');
    fireVolley(host,[1.25,1.79,1.65,1.32]);
    fireVolley(guest,[1,2,1,2]);
    for(let i=0;i<3200 && (host.phase==='flying'||host.phase==='fever');i++) stepBoard(host,DT);
    expect(host.phase).toBe('aiming');
    const data=packTurn(host);
    expect(data.length).toBeLessThan(48000);
    expect(settleTurn(guest,data)).toBe(true);
    expect(packTurn(guest)).toBe(data);
    expect(settleTurn(guest,'bad')).toBe(false);
  }
});
it('finishes shots for every guardian across all clearings', () => {
  const times:number[]=[];
  for(const map of ARCHETYPES) for(const m of MASTER_LIST) for(let i=0;i<24;i++) {
    const board = createBoardState(generateBoard({seed:8989+i,stage:map.minStage,archetype:map.id}), 'roguelike',[m.id],[]);
    const angle=0.2+i*2.74/23;
    const path=simulateTrajectory(board,0,angle,90,true);
    fireVolley(board,[angle]);
    stepBoard(board,DT);
    expect(board.balls[0].x).toBeCloseTo(path.points[0].x,5);
    let t=1;
    while(t<4000 && (board.phase==='flying'||board.phase==='fever')) {stepBoard(board,DT); t++;}
    times.push(t/120);
    expect(t).toBeLessThan(4000);
    expect(Number.isFinite(board.cannons[0].score)).toBe(true);
  }
  times.sort((a,b)=>a-b);
  console.log('shots',times.length,'median',times[times.length>>1],'p95',times[Math.floor(times.length*.95)],'max',times.at(-1));
},60000);
