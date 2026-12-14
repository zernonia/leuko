// The sound files, embedded. `?inline` makes the bundler hand each one over as
// a data URI, so the game needs no fetches (works offline and under strict
// hosting rules). This module is loaded on demand, after the first click.

import shoot from '../audio/shoot.mp3?inline';
import hit from '../audio/hit.mp3?inline';
import kill from '../audio/kill.mp3?inline';
import hurt from '../audio/hurt.mp3?inline';
import pickup from '../audio/pickup.mp3?inline';
import heal from '../audio/heal.mp3?inline';
import door from '../audio/door.mp3?inline';
import clear from '../audio/clear.mp3?inline';
import click from '../audio/click.mp3?inline';
import buy from '../audio/buy.mp3?inline';
import versus from '../audio/versus.mp3?inline';
import land from '../audio/land.mp3?inline';
import fall from '../audio/fall.mp3?inline';
import bite from '../audio/bite.mp3?inline';
import alarm from '../audio/alarm.mp3?inline';
import lose from '../audio/lose.mp3?inline';
import win from '../audio/win.mp3?inline';
import clone from '../audio/clone.mp3?inline';
import page from '../audio/page.mp3?inline';
import explore from '../audio/bgm-explore.mp3?inline';
import queen from '../audio/bgm-queen.mp3?inline';
import deep from '../audio/bgm-deep.mp3?inline';
import deepqueen from '../audio/bgm-deepqueen.mp3?inline';

export const SFX: Record<string, string> = { shoot, hit, kill, hurt, pickup, heal, door, clear, click, buy, versus, land, fall, bite, alarm, lose, win, clone, page };
export const MUSIC: Record<string, string> = { explore, queen, deep, deepqueen };
