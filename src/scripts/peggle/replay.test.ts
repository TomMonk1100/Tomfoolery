import { describe, it, expect } from 'vitest';
import { createBoardState, fireVolley, stepBoard, simulateTrajectory } from './sim/physics';
import { generateBoard } from './sim/generator';
import { DT } from './sim/types';
import { ShotReel } from './view/replay';

describe('River arcade', () => {
  it('freezes a shot without changing the board and keeps only eight seconds', () => {
    const reel = new ShotReel();
    const b = createBoardState(generateBoard({seed:43,stage:1}), 'roguelike', ['monkey'], []);
    fireVolley(b,[1.8]);
    const start = JSON.stringify(b);
    for(let i=0; i<1200; i++) reel.record(b);
    reel.mark('Twin suns',10000);
    reel.finish();
    expect(JSON.stringify(b)).toBe(start);
    expect(reel.best?.frames.length).toBe(192);
    const shot = reel.best!.frames[0].board;
    stepBoard(b,DT);
    expect(b.balls[0].x).not.toBe(shot.balls[0].x);
    expect(shot.cannons[0]).not.toBe(b.cannons[0]);
    for(let i=0;i<35;i++) reel.record(b);
    reel.finish();
    expect(reel.best!.caption).toBe('Twin suns');
    expect(reel.last).not.toBe(reel.best);
  });
  it('the current carries the live shot to the predicted location', () => {
    const spec = generateBoard({seed:2,stage:1,archetype:'porch-fence'});
    const b = createBoardState(spec, 'roguelike', ['monkey'], []);
    b.pegs = b.pegs.filter(p=>p.y>390);
    b.bumpers = []; b.portals = [];
    const path = simulateTrajectory(b,0,Math.PI/2);
    fireVolley(b,[Math.PI/2]);
    for(let i=0;i<=44;i++) stepBoard(b,DT);
    expect(b.balls[0].x).toBeGreaterThan(400);
    expect(b.balls[0].x).toBeCloseTo(path.points[11].x,5);
  });
  it('a blue hit cannot repeat the two sun reward', () => {
    const b=createBoardState(generateBoard({seed:2,stage:1,archetype:'pour-over'}),'roguelike',['monkey'],[]);
    const p=b.pegs.find(p=>p.shape==='circle' && p.kind==='blue')!;
    fireVolley(b,[Math.PI/2]);
    const ball=b.balls[0];
    ball.x=p.x; ball.y=p.y-p.r-ball.r+1;
    ball.orangeHitsThisShot=2;
    stepBoard(b,DT);
    expect(p.lit).toBe(true);
    expect(b.styleShots.some(s=>s.label==='Twin suns')).toBe(false);
  });
});
