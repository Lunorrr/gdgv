import 'dotenv/config';
import dns from 'dns/promises';
import express, { type Request as ExpressRequest, type Response as ExpressResponse } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { Readable } from 'stream';
import type { ReadableStream as NodeWebReadableStream } from 'stream/web';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import WebSocket, { WebSocketServer } from 'ws';
import {
  GROQ_SUPPORTED_MODELS,
  LUX_GEMINI_MODEL,
  getAvailableAiModels,
  resolveAiExecutionPlan,
} from './src/utils/aiRouting';
import {
  decodeGatewayPath,
  resolveGatewayTarget,
  rewriteCssUrls,
  rewriteHtmlForGateway,
  rewriteJsForGateway,
  rewriteLocationHeader,
  rewriteSetCookieHeader,
} from './src/utils/gatewayRewriter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SKIP_REQ_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'accept-encoding',
  'origin',
  'referer',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
]);

const STRIP_RES_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-opener-policy',
  'cross-origin-embedder-policy',
  'cross-origin-resource-policy',
  'strict-transport-security',
  'set-cookie',
  'alt-svc',
  'upgrade',
  'http2-settings',
]);

const LUX_INTERNAL_PREFIXES = [
  '/gw',
  '/api/ws',
  '/@vite',
  '/@react-refresh',
  '/@id',
  '/@fs',
  '/src/',
  '/node_modules/',
  '/sw.js',
  '/favicon',
  '/manifest',
];

const GROQ_ALLOWED_MODELS = new Set<string>(GROQ_SUPPORTED_MODELS);

interface ArchiveMovieItem {
  id: string;
  title: string;
  year: string;
  runtime: string;
  genre: string;
  category: 'Trending' | 'Sci-Fi' | 'Horror' | 'Animation' | 'Classics';
  description: string;
  posterUrl: string;
  imdbId?: string;
}

interface ArchiveMusicItem {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  category: 'Featured' | 'Lo-Fi & Beats' | 'Electronic & Synth' | 'Soundtracks' | 'Jazz & Classical';
  description: string;
  coverUrl: string;
  coverFile?: string;
}

const FEATURED_PUBLIC_DOMAIN_MOVIES: ArchiveMovieItem[] = [
  {
    id: 'wing_it',
    title: 'Wing It!',
    year: '2023',
    runtime: '6 min',
    genre: 'Animation · Action',
    category: 'Trending',
    description: 'High-energy open-source Blender Studio adventure about a resourceful dog and a chaotic rocket.',
    posterUrl: '/api/movies/poster?id=wing_it',
    imdbId: 'tt29064660',
  },
  {
    id: 'charge-blender-open-movie-1608p',
    title: 'Charge',
    year: '2022',
    runtime: '5 min',
    genre: 'Sci-Fi · Action',
    category: 'Trending',
    description: 'Modern dystopian action short inside an energy-starved battery factory from Blender Studio.',
    posterUrl: '/api/movies/poster?id=charge-blender-open-movie-1608p',
    imdbId: 'tt24249894',
  },
  {
    id: 'sprite-fright',
    title: 'Sprite Fright',
    year: '2021',
    runtime: '11 min',
    genre: 'Horror · Comedy',
    category: 'Trending',
    description: 'An 80s-inspired forest horror comedy following teens who trespass on mystical mushroom sprites.',
    posterUrl: '/api/movies/poster?id=sprite-fright',
    imdbId: 'tt15799640',
  },
  {
    id: 'scp-overlord',
    title: 'SCP: Overlord',
    year: '2020',
    runtime: '35 min',
    genre: 'Tactical Sci-Fi · Horror',
    category: 'Trending',
    description: 'Modern tactical horror thriller tracking an elite squad investigating an anomalous rural compound.',
    posterUrl: '/api/movies/poster?id=scp-overlord',
    imdbId: 'tt13485734',
  },
  {
    id: 'spring_blenderopenmovie',
    title: 'Spring',
    year: '2019',
    runtime: '8 min',
    genre: 'Fantasy · Adventure',
    category: 'Animation',
    description: 'Atmospheric modern fantasy following a shepherd girl and her dog restoring life to a frozen valley.',
    posterUrl: '/api/movies/poster?id=spring_blenderopenmovie',
    imdbId: 'tt10162780',
  },
  {
    id: 'agent327operationbarbershop',
    title: 'Agent 327: Operation Barbershop',
    year: '2017',
    runtime: '4 min',
    genre: 'Action · Spy',
    category: 'Animation',
    description: 'Stylized secret-agent heist inside an Amsterdam barbershop packed with kinetic combat.',
    posterUrl: '/api/movies/poster?id=agent327operationbarbershop',
    imdbId: 'tt6892356',
  },
  {
    id: 'CaminandesLlamigos',
    title: 'Caminandes 3: Llamigos',
    year: '2016',
    runtime: '3 min',
    genre: 'Animation · Comedy',
    category: 'Animation',
    description: 'Crisp modern Patagonian comedy starring Koro the llama battling an unlikely winter rival.',
    posterUrl: '/api/movies/poster?id=CaminandesLlamigos',
    imdbId: 'tt5368180',
  },
  {
    id: 'CosmosLaundromatFirstCycle',
    title: 'Cosmos Laundromat',
    year: '2015',
    runtime: '12 min',
    genre: 'Sci-Fi · Surreal',
    category: 'Sci-Fi',
    description: 'A strange salesman offers a stranded sheep on a desolate island the chance at any life.',
    posterUrl: '/api/movies/poster?id=CosmosLaundromatFirstCycle',
    imdbId: 'tt4882400',
  },
  {
    id: 'Tears-of-Steel',
    title: 'Tears of Steel',
    year: '2012',
    runtime: '12 min',
    genre: 'Sci-Fi · Cyberpunk',
    category: 'Sci-Fi',
    description: 'Futuristic Amsterdam cyberpunk sci-fi film blending live-action and VFX robots.',
    posterUrl: '/api/movies/poster?id=Tears-of-Steel',
    imdbId: 'tt2285752',
  },
  {
    id: 'Sintel',
    title: 'Sintel',
    year: '2010',
    runtime: '15 min',
    genre: 'Animation · Fantasy',
    category: 'Trending',
    description: 'Epic fantasy short following a lone warrior searching across ruins for a young dragon.',
    posterUrl: '/api/movies/poster?id=Sintel',
    imdbId: 'tt1727587',
  },
  {
    id: 'ElephantsDream',
    title: 'Elephants Dream',
    year: '2006',
    runtime: '11 min',
    genre: 'Sci-Fi · Surreal',
    category: 'Sci-Fi',
    description: 'Two explorers navigate an intricate, shifting mechanical world in the pioneering Blender open movie.',
    posterUrl: '/api/movies/poster?id=ElephantsDream',
    imdbId: 'tt0807840',
  },
  {
    id: 'BigBuckBunny_328',
    title: 'Big Buck Bunny',
    year: '2008',
    runtime: '10 min',
    genre: 'Animation · Comedy',
    category: 'Animation',
    description: 'Bright 3D animated comedy from Blender Institute starring a gentle giant rabbit.',
    posterUrl: '/api/movies/poster?id=BigBuckBunny_328',
    imdbId: 'tt1254207',
  },
  {
    id: 'Sita_Sings_the_Blues',
    title: 'Sita Sings the Blues',
    year: '2008',
    runtime: '82 min',
    genre: 'Animation · Musical',
    category: 'Animation',
    description: 'Nina Paley’s acclaimed animated feature weaving ancient myth, jazz vocals, and vibrant hand-drawn art.',
    posterUrl: '/api/movies/poster?id=Sita_Sings_the_Blues',
    imdbId: 'tt1172203',
  },
  {
    id: 'PioneerOneS01E01',
    title: 'Pioneer One',
    year: '2010',
    runtime: '34 min',
    genre: 'Sci-Fi · Mystery',
    category: 'Sci-Fi',
    description: 'Modern indie sci-fi drama sparked by a mysterious object falling from orbit into Montana.',
    posterUrl: '/api/movies/poster?id=PioneerOneS01E01',
    imdbId: 'tt1748166',
  },
  {
    id: 'no_through_road',
    title: 'No Through Road',
    year: '2008',
    runtime: '9 min',
    genre: 'Found Footage · Horror',
    category: 'Horror',
    description: 'Cult modern found-footage horror thriller set on an endless, looping dark country road.',
    posterUrl: '/api/movies/poster?id=no_through_road',
  },
  {
    id: 'Night.Of.The.Living.Dead_1080p',
    title: 'Night of the Living Dead',
    year: '1968',
    runtime: '96 min',
    genre: 'Horror · Classic',
    category: 'Horror',
    description: 'George A. Romero’s landmark survival horror set inside an isolated farmhouse.',
    posterUrl: '/api/movies/poster?id=Night.Of.The.Living.Dead_1080p',
    imdbId: 'tt0063350',
  },
  {
    id: 'CarnivalofSouls',
    title: 'Carnival of Souls',
    year: '1962',
    runtime: '78 min',
    genre: 'Psychological · Horror',
    category: 'Horror',
    description: 'Eerie independent cult horror following a church organist drawn toward an abandoned lakefront pavilion.',
    posterUrl: '/api/movies/poster?id=CarnivalofSouls',
    imdbId: 'tt0055830',
  },
  {
    id: 'house_on_haunted_hill_ipod',
    title: 'House on Haunted Hill',
    year: '1959',
    runtime: '75 min',
    genre: 'Mystery · Horror',
    category: 'Horror',
    description: 'Vincent Price hosts five strangers locked inside a supposedly haunted mansion for a midnight wager.',
    posterUrl: '/api/movies/poster?id=house_on_haunted_hill_ipod',
    imdbId: 'tt0051744',
  },
  {
    id: 'TheLastManOnEarth_72',
    title: 'The Last Man on Earth',
    year: '1964',
    runtime: '86 min',
    genre: 'Sci-Fi · Horror',
    category: 'Sci-Fi',
    description: 'Vincent Price stars as the lone survivor of a global plague defending his fortified home after dusk.',
    posterUrl: '/api/movies/poster?id=TheLastManOnEarth_72',
    imdbId: 'tt0058700',
  },
  {
    id: 'Nosferatu_most_complete_version_93_mins.',
    title: 'Nosferatu',
    year: '1922',
    runtime: '93 min',
    genre: 'Gothic · Horror',
    category: 'Horror',
    description: 'F. W. Murnau’s haunting silent vampire masterpiece restored in full moody monochrome.',
    posterUrl: '/api/movies/poster?id=Nosferatu_most_complete_version_93_mins.',
    imdbId: 'tt0013442',
  },
  {
    id: 'Metropolis1927EnglishVersion',
    title: 'Metropolis',
    year: '1927',
    runtime: '115 min',
    genre: 'Sci-Fi · Dystopian',
    category: 'Sci-Fi',
    description: 'Fritz Lang’s monumental futuristic city of towering skyscrapers and underground machine workers.',
    posterUrl: '/api/movies/poster?id=Metropolis1927EnglishVersion',
    imdbId: 'tt0017136',
  },
  {
    id: 'VoyagetothePlanetofPrehistoricWomen',
    title: 'Voyage to the Planet of Prehistoric Women',
    year: '1968',
    runtime: '79 min',
    genre: 'Sci-Fi · Space',
    category: 'Sci-Fi',
    description: 'Cosmonauts stranded on Venus encounter hostile storms and mysterious inhabitants in retro sci-fi fashion.',
    posterUrl: '/api/movies/poster?id=VoyagetothePlanetofPrehistoricWomen',
    imdbId: 'tt0063790',
  },
  {
    id: 'superman_1941',
    title: 'Superman (1941)',
    year: '1941',
    runtime: '10 min',
    genre: 'Animation · Action',
    category: 'Animation',
    description: 'Max Fleischer’s luminous hand-inked Technicolor Superman theatrical short against the Mad Scientist.',
    posterUrl: '/api/movies/poster?id=superman_1941',
    imdbId: 'tt0034247',
  },
  {
    id: 'JungleBook',
    title: 'The Jungle Book',
    year: '1942',
    runtime: '108 min',
    genre: 'Adventure · Fantasy',
    category: 'Classics',
    description: 'Lush Technicolor adventure following young Mowgli raised by wolves in the Indian jungle.',
    posterUrl: '/api/movies/poster?id=JungleBook',
    imdbId: 'tt0034928',
  },
  {
    id: 'detour_1945',
    title: 'Detour (4K Colorized)',
    year: '1945',
    runtime: '68 min',
    genre: 'Film Noir · Thriller',
    category: 'Classics',
    description: 'Gritty existential highway noir about a pianist hitchhiking west whose ride ends in fatal trouble.',
    posterUrl: '/api/movies/poster?id=detour_1945',
    imdbId: 'tt0037638',
  },
  {
    id: 'HisGirlFriday',
    title: 'His Girl Friday',
    year: '1940',
    runtime: '92 min',
    genre: 'Comedy · Classic',
    category: 'Classics',
    description: 'Howard Hawks’s rapid-fire newsroom comedy starring Cary Grant and Rosalind Russell.',
    posterUrl: '/api/movies/poster?id=HisGirlFriday',
    imdbId: 'tt0032599',
  },
  {
    id: 'The_General_Buster_Keaton',
    title: 'The General',
    year: '1926',
    runtime: '78 min',
    genre: 'Action · Silent',
    category: 'Classics',
    description: 'Buster Keaton’s iconic locomotive chase packed with real practical train stunts.',
    posterUrl: '/api/movies/poster?id=The_General_Buster_Keaton',
    imdbId: 'tt0017925',
  },
  {
    id: 'TheFastandtheFuriousJohnIreland1954goofyrip',
    title: 'The Fast and the Furious (1954)',
    year: '1954',
    runtime: '74 min',
    genre: 'Action · Racing',
    category: 'Classics',
    description: 'Classic high-speed cross-border sports car escape starring John Ireland and Dorothy Malone.',
    posterUrl: '/api/movies/poster?id=TheFastandtheFuriousJohnIreland1954goofyrip',
    imdbId: 'tt0046969',
  },
  {
    id: 'ThePhantomoftheOpera',
    title: 'The Phantom of the Opera',
    year: '1925',
    runtime: '106 min',
    genre: 'Gothic · Classic',
    category: 'Classics',
    description: 'Lon Chaney’s legendary silent horror inside the shadowy catacombs beneath the Paris Opera.',
    posterUrl: '/api/movies/poster?id=ThePhantomoftheOpera',
    imdbId: 'tt0016220',
  },
  {
    id: 'charlie_chaplin_film_fest',
    title: 'Charlie Chaplin Festival',
    year: '1938',
    runtime: '77 min',
    genre: 'Comedy · Anthology',
    category: 'Classics',
    description: 'Restored Mutual-era Chaplin comedy collection featuring The Adventurer, Easy Street, and The Immigrant.',
    posterUrl: '/api/movies/poster?id=charlie_chaplin_film_fest',
  },
];

const FEATURED_OPEN_MUSIC: ArchiveMusicItem[] = [
  {
    id: 'DWK217',
    title: 'Nightwalker (Vol. 1)',
    artist: 'Boogie Belgique',
    year: '2013',
    genre: 'Electro Swing · Trip-Hop',
    category: 'Featured',
    description: 'Warm downtempo horns, dusty breakbeats, and nocturnal noir instrumentation from Dusted Wax Kingdom.',
    coverUrl: '/api/music/cover?id=DWK217',
    coverFile: 'Boogie_Belgique_-_Nightwalker_Vol._1.jpg',
  },
  {
    id: 'DWK155',
    title: 'Lush Life (EP)',
    artist: 'Poldoore',
    year: '2012',
    genre: 'Chillhop · Instrumental',
    category: 'Featured',
    description: 'Sun-drenched soulful guitar loops and smooth late-night boom-bap rhythms.',
    coverUrl: '/api/music/cover?id=DWK155',
    coverFile: 'Poldoore_-_Lush_Life.jpg',
  },
  {
    id: 'DWK123',
    title: 'Curses From Past Times',
    artist: 'ProleteR',
    year: '2012',
    genre: 'Swing · Hip-Hop Beats',
    category: 'Featured',
    description: 'Vintage jazz cuts flipped into crisp modern instrumental hip-hop.',
    coverUrl: '/api/music/cover?id=DWK123',
    coverFile: 'ProleteR_-_Curses_From_Past_Times.jpg',
  },
  {
    id: 'undertaleost_202004',
    title: 'Undertale Complete Soundtrack',
    artist: 'Toby Fox',
    year: '2015',
    genre: 'Chiptune · Soundtrack',
    category: 'Featured',
    description: 'Beloved melodic synth & orchestral game soundtrack full of memorable motifs.',
    coverUrl: '/api/music/cover?id=undertaleost_202004',
  },
  {
    id: 'SCL160',
    title: 'Cold Wave',
    artist: 'Tigerberry',
    year: '2015',
    genre: 'Synthwave · Dreamwave',
    category: 'Featured',
    description: 'Shimmery analog synth textures, slow-burning neon basslines, and lush retro atmosphere.',
    coverUrl: '/api/music/cover?id=SCL160',
  },
  {
    id: 'ariesbeatschilltrap',
    title: 'Chill Trap Midnight',
    artist: 'Aries Beats',
    year: '2020',
    genre: 'Chill Trap · Synth',
    category: 'Lo-Fi & Beats',
    description: 'Clean nocturnal 808s and atmospheric synth pads built for late-night focus.',
    coverUrl: '/api/music/cover?id=ariesbeatschilltrap',
  },
  {
    id: 'LofiBeatsRadioEpisodeTen2619',
    title: 'Lo-Fi Beats Radio Session',
    artist: 'Andre Ramone',
    year: '2019',
    genre: 'Lo-Fi Hip-Hop',
    category: 'Lo-Fi & Beats',
    description: 'Warm vinyl crackle, mellow Rhodes keys, and relaxed study grooves.',
    coverUrl: '/api/music/cover?id=LofiBeatsRadioEpisodeTen2619',
  },
  {
    id: 'mikechinobeatsdemigods',
    title: 'Demigods Instrumental Tape',
    artist: 'Mike Chino Beats',
    year: '2020',
    genre: 'Lo-Fi · Beats',
    category: 'Lo-Fi & Beats',
    description: 'Hard-hitting melodic trap & lo-fi instrumental showcase.',
    coverUrl: '/api/music/cover?id=mikechinobeatsdemigods',
  },
  {
    id: 'Hiphop-Farwest_-_Beatz',
    title: 'Farwest Beatz Tape',
    artist: 'DJ Farwest',
    year: '2020',
    genre: 'Instrumental Hip-Hop',
    category: 'Lo-Fi & Beats',
    description: 'Crisp underground percussion, chopped soul samples, and boom-bap bass.',
    coverUrl: '/api/music/cover?id=Hiphop-Farwest_-_Beatz',
    coverFile: 'Beatz-Cover_s.jpg',
  },
  {
    id: 'DWK127',
    title: "Cookin' Session (EP)",
    artist: 'Kova',
    year: '2012',
    genre: 'Downtempo · Beats',
    category: 'Lo-Fi & Beats',
    description: 'Laid-back downtempo textures and smooth sampled drums.',
    coverUrl: '/api/music/cover?id=DWK127',
    coverFile: 'Kova_-_Cookin_Session.jpg',
  },
  {
    id: 'badpanda100',
    title: 'Handbook — Centenary',
    artist: 'Handbook',
    year: '2014',
    genre: 'Chillhop · Electronic',
    category: 'Lo-Fi & Beats',
    description: 'Lush future-soul chords and warm off-grid percussion.',
    coverUrl: '/api/music/cover?id=badpanda100',
    coverFile: 'Handbook.jpg',
  },
  {
    id: 'the_eye_of_truth',
    title: 'The Eye Of Truth',
    artist: 'Driver',
    year: '2020',
    genre: 'Vaporwave · Chillwave',
    category: 'Electronic & Synth',
    description: 'Hazy midnight synth loops and warm nostalgic tape saturation.',
    coverUrl: '/api/music/cover?id=the_eye_of_truth',
  },
  {
    id: 'SaxxxNaito',
    title: 'Saxxx Naito',
    artist: 'Naito',
    year: '2020',
    genre: 'Future Funk · Vaporwave',
    category: 'Electronic & Synth',
    description: 'Neon-lit midnight saxophone hooks layered over crisp dancefloor percussion.',
    coverUrl: '/api/music/cover?id=SaxxxNaito',
  },
  {
    id: 'mtk140',
    title: "I'll Meet You There EP",
    artist: 'ST',
    year: '2014',
    genre: 'Electronic · Ambient',
    category: 'Electronic & Synth',
    description: 'Glassy minimalist electronica and deep atmospheric bass textures.',
    coverUrl: '/api/music/cover?id=mtk140',
    coverFile: 'mtk140large.jpg',
  },
  {
    id: 'MIXG032',
    title: 'Retrovision',
    artist: 'Zipp & Archive Artists',
    year: '2013',
    genre: 'Synth · Electro',
    category: 'Electronic & Synth',
    description: 'Upbeat retro-futuristic electro & synth-pop compilation.',
    coverUrl: '/api/music/cover?id=MIXG032',
    coverFile: 'cover.jpg',
  },
  {
    id: 'pn037',
    title: 'Boo Boo Sessions',
    artist: 'Francisco Pinto',
    year: '2008',
    genre: 'Minimal · Electronic',
    category: 'Electronic & Synth',
    description: 'Hypnotic analog synth arpeggios and clean percussive textures.',
    coverUrl: '/api/music/cover?id=pn037',
    coverFile: 'pn037.jpg',
  },
  {
    id: 'pkmn-dppt-soundtrack',
    title: 'Sinnoh Symphonic Collection',
    artist: 'Junichi Masuda',
    year: '2006',
    genre: 'Game OST · Piano',
    category: 'Soundtracks',
    description: 'Crisp piano leads and iconic nocturnal adventure themes.',
    coverUrl: '/api/music/cover?id=pkmn-dppt-soundtrack',
    coverFile: 'Cover 1.jpg',
  },
  {
    id: 'pkmn-hgss-soundtrack',
    title: 'Johto Master Collection',
    artist: 'Shota Kageyama',
    year: '2009',
    genre: 'Game OST · Orchestral',
    category: 'Soundtracks',
    description: 'Orchestrated acoustic & classic chiptune score spanning timeless tracks.',
    coverUrl: '/api/music/cover?id=pkmn-hgss-soundtrack',
    coverFile: 'Cover 1.png',
  },
  {
    id: 'pkmn-black-white-soundtrack',
    title: 'Unova Super Collection',
    artist: 'Shota Kageyama',
    year: '2010',
    genre: 'Game OST · Electronic',
    category: 'Soundtracks',
    description: 'High-energy orchestral brass blended with crisp electronic motifs.',
    coverUrl: '/api/music/cover?id=pkmn-black-white-soundtrack',
    coverFile: 'Cover 1.jpg',
  },
  {
    id: 'JazzSelection',
    title: 'Midnight Jazz Selection',
    artist: 'Willow Neilson & Ensemble',
    year: '2014',
    genre: 'Jazz · Lounge',
    category: 'Jazz & Classical',
    description: 'Smoky brushed snare drums, upright bass, and late-night brass arrangements.',
    coverUrl: '/api/music/cover?id=JazzSelection',
  },
  {
    id: '100ClassicalMusicMasterpieces',
    title: '100 Classical Masterpieces',
    artist: 'Purcell, Bach & Ensemble',
    year: '2012',
    genre: 'Classical · Chamber',
    category: 'Jazz & Classical',
    description: 'Essential timeless orchestral & chamber movements in crisp open archive recordings.',
    coverUrl: '/api/music/cover?id=100ClassicalMusicMasterpieces',
  },
  {
    id: 'badpanda089',
    title: 'After All The Sea',
    artist: 'Populous & Ensemble',
    year: '2013',
    genre: 'Ambient · Brass',
    category: 'Jazz & Classical',
    description: 'Mediterranean marching brass layered with dreamy contemporary electronics.',
    coverUrl: '/api/music/cover?id=badpanda089',
    coverFile: 'LasinoELaLuna.jpg',
  },
];

function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  if (clean.startsWith('::ffff:')) {
    return isPrivateIpAddress(clean.slice('::ffff:'.length));
  }

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
    return false;
  }

  if (net.isIPv6(clean)) {
    if (
      clean === '::' ||
      clean === '::1' ||
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe80')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  if (net.isIP(host)) {
    return isPrivateIpAddress(host);
  }

  return false;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted');
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error('Blocked private or local target host');
  }

  if (!net.isIP(parsed.hostname)) {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateIpAddress(r.address))) {
      throw new Error('Target resolved to a restricted network address');
    }
  }

  return parsed;
}

function applyCorsHeaders(res: ExpressResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'X-Lux-Proxy, X-Lux-Final-Url, Content-Type',
  );
}

function buildForwardHeaders(
  req: ExpressRequest,
  targetUrl: URL,
  defaultAccept = '*/*',
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (SKIP_REQ_HEADERS.has(lower) || lower.startsWith('sec-fetch-')) continue;
    if (typeof value === 'string') {
      out[key] = value;
    } else if (Array.isArray(value) && value.length > 0) {
      out[key] = value.join(', ');
    }
  }

  out['User-Agent'] = BROWSER_USER_AGENT;
  out['Referer'] = `${targetUrl.origin}/`;

  const method = req.method.toUpperCase();
  if (req.headers.origin || (method !== 'GET' && method !== 'HEAD')) {
    out['Origin'] = targetUrl.origin;
  }

  if (!out['Accept'] && !out['accept']) {
    out['Accept'] = defaultAccept;
  }
  if (!out['Accept-Language'] && !out['accept-language']) {
    out['Accept-Language'] = 'en-US,en;q=0.9';
  }
  return out;
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: Buffer;
    timeoutMs?: number;
    includeOrigin?: boolean;
  },
): Promise<{ response: Response; finalUrl: string }> {
  const method = (options?.method || 'GET').toUpperCase();
  const timeoutMs = options?.timeoutMs ?? 25000;
  let currentUrl = (await assertSafeExternalUrl(initialUrl)).toString();
  const maxRedirects = 6;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const targetObj = new URL(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const hasBody =
        method !== 'GET' &&
        method !== 'HEAD' &&
        options?.body &&
        options.body.length > 0;

      const reqHeaders: Record<string, string> = {
        ...(options?.headers ?? {}),
        'User-Agent': BROWSER_USER_AGENT,
        Referer: `${targetObj.origin}/`,
      };
      if (options?.includeOrigin || (method !== 'GET' && method !== 'HEAD')) {
        reqHeaders['Origin'] = targetObj.origin;
      }

      const upstream = await fetch(currentUrl, {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: reqHeaders,
        body: hasBody ? new Uint8Array(options!.body!) : undefined,
      });

      const isRedirect =
        upstream.status === 301 ||
        upstream.status === 302 ||
        upstream.status === 303 ||
        upstream.status === 307 ||
        upstream.status === 308;

      if (isRedirect && (method === 'GET' || method === 'HEAD')) {
        const location = upstream.headers.get('location');
        if (!location) {
          return { response: upstream, finalUrl: currentUrl };
        }
        const resolvedRedirect = new URL(location, currentUrl).toString();
        currentUrl = (await assertSafeExternalUrl(resolvedRedirect)).toString();
        continue;
      }

      return { response: upstream, finalUrl: currentUrl };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error('Too many upstream redirects');
}

function sendProxyError(res: ExpressResponse, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Upstream fetch error';
  const status =
    message.includes('Blocked') || message.includes('restricted')
      ? 403
      : message.includes('Invalid') || message.includes('Only http')
        ? 400
        : 502;
  applyCorsHeaders(res);
  res.status(status).json({ error: message });
}

function sanitizeWsCloseCode(code?: number): number | undefined {
  if (typeof code !== 'number') return undefined;
  if (code === 1000 || (code >= 3000 && code <= 4999)) return code;
  if (code >= 1001 && code <= 1014 && code !== 1005 && code !== 1006) return code;
  return 1000;
}

function isGatewayScriptContentType(contentType: string): boolean {
  return (
    contentType.includes('javascript') ||
    contentType.includes('ecmascript') ||
    contentType.includes('application/x-javascript')
  );
}

async function handleGatewayProxyRequest(
  req: ExpressRequest,
  res: ExpressResponse,
  targetUrlRaw: string,
): Promise<void> {
  applyCorsHeaders(res);
  try {
    const parsedTarget = await assertSafeExternalUrl(targetUrlRaw);
    const reqBody = Buffer.isBuffer(req.body) ? req.body : undefined;
    const { response: upstream, finalUrl } = await fetchWithSafeRedirects(targetUrlRaw, {
      method: req.method,
      headers: buildForwardHeaders(req, parsedTarget),
      body: reqBody,
      timeoutMs: 25000,
      includeOrigin: Boolean(req.headers.origin),
    });

    const contentTypeLower = (upstream.headers.get('content-type') || '').toLowerCase();
    const isBinaryStream =
      upstream.status === 206 ||
      contentTypeLower.startsWith('video/') ||
      contentTypeLower.startsWith('audio/') ||
      contentTypeLower.includes('application/octet-stream');

    upstream.headers.forEach((val, key) => {
      const lower = key.toLowerCase();
      if (STRIP_RES_HEADERS.has(lower)) {
        if (
          isBinaryStream &&
          (lower === 'content-length' || lower === 'content-range' || lower === 'accept-ranges')
        ) {
          res.setHeader(key, val);
        }
        return;
      }
      if (lower === 'location') {
        res.setHeader('Location', rewriteLocationHeader(val, finalUrl));
        return;
      }
      res.setHeader(key, val);
    });

    const setCookies =
      typeof upstream.headers.getSetCookie === 'function'
        ? upstream.headers.getSetCookie()
        : [];
    for (const c of setCookies) {
      res.append('Set-Cookie', rewriteSetCookieHeader(c));
    }

    res.setHeader('X-Lux-Proxy', '1');
    res.setHeader('X-Lux-Final-Url', finalUrl);
    res.setHeader('Cache-Control', 'no-store');

    if (upstream.status === 204 || upstream.status === 304 || req.method === 'HEAD') {
      res.status(upstream.status).end();
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();

    if (
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml+xml')
    ) {
      const rawHtml = await upstream.text();
      const rewrittenHtml = rewriteHtmlForGateway(rawHtml, finalUrl);
      res.status(upstream.status);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(rewrittenHtml);
      return;
    }

    if (contentType.includes('text/css')) {
      const rawCss = await upstream.text();
      const rewrittenCss = rewriteCssUrls(rawCss, finalUrl);
      res.status(upstream.status);
      res.setHeader('Content-Type', 'text/css; charset=utf-8');
      res.send(rewrittenCss);
      return;
    }

    if (isGatewayScriptContentType(contentType)) {
      const rawJs = await upstream.text();
      const rewrittenJs = rewriteJsForGateway(rawJs);
      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.send(rewrittenJs);
      return;
    }

    if (contentType.includes('application/json') && finalUrl.includes('importmap')) {
      const rawJson = await upstream.text();
      try {
        const parsed = JSON.parse(rawJson) as {
          imports?: Record<string, string>;
          scopes?: Record<string, Record<string, string>>;
        };
        if (parsed && typeof parsed === 'object') {
          if (parsed.imports && typeof parsed.imports === 'object') {
            for (const [k, v] of Object.entries(parsed.imports)) {
              if (typeof v === 'string') {
                parsed.imports[k] = resolveGatewayTarget(v, finalUrl) || v;
              }
            }
          }
          if (parsed.scopes && typeof parsed.scopes === 'object') {
            for (const scopeMap of Object.values(parsed.scopes)) {
              if (scopeMap && typeof scopeMap === 'object') {
                for (const [k, v] of Object.entries(scopeMap)) {
                  if (typeof v === 'string') {
                    scopeMap[k] = resolveGatewayTarget(v, finalUrl) || v;
                  }
                }
              }
            }
          }
          res.status(upstream.status);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.send(JSON.stringify(parsed));
          return;
        }
      } catch {
        // fall through to raw buffer
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.send(rawJson);
      return;
    }

    if (isBinaryStream && upstream.body) {
      if (!upstream.headers.get('accept-ranges')) {
        res.setHeader('Accept-Ranges', 'bytes');
      }
      res.status(upstream.status);
      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      req.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status).send(buffer);
  } catch (err) {
    sendProxyError(res, err);
  }
}

function isInternalLuxPath(pathname: string): boolean {
  if (pathname === '/' || pathname === '/index.html') return true;
  return LUX_INTERNAL_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  const rawBodyMiddleware = express.raw({ type: '*/*', limit: '25mb' });
  const jsonMiddleware = express.json({ limit: '1mb' });

  app.get('/api/health', (_req, res) => {
    applyCorsHeaders(res);
    res.json({ ok: true, service: 'lux-unblocker-proxy', gateway: true, websocket: true });
  });

  // Upstream latency & reachability probe for multi-endpoint health indicator
  app.get('/api/proxy/probe', async (_req, res) => {
    applyCorsHeaders(res);
    const started = Date.now();
    try {
      const { response } = await fetchWithSafeRedirects('https://www.google.com/generate_204', {
        timeoutMs: 1800,
      });
      const latencyMs = Date.now() - started;
      res.json({
        ok: response.ok || response.status === 204,
        status: response.status,
        latencyMs,
        service: 'lux-builtin-relay',
        gateway: true,
        websocket: true,
      });
    } catch {
      try {
        const { response } = await fetchWithSafeRedirects('https://example.com/', {
          timeoutMs: 1800,
        });
        const latencyMs = Date.now() - started;
        res.json({
          ok: response.ok,
          status: response.status,
          latencyMs,
          service: 'lux-builtin-relay',
          gateway: true,
          websocket: true,
        });
      } catch (err) {
        const latencyMs = Date.now() - started;
        res.status(502).json({
          ok: false,
          status: 502,
          latencyMs,
          error: err instanceof Error ? err.message : 'Probe failed',
        });
      }
    }
  });

  // Server-side AI Assistant (/api/ai/*) supporting Gemini (@google/genai) + Groq with seamless failover
  app.get('/api/ai/status', (_req, res) => {
    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const hasGroq = Boolean(groqKey);
    const hasGemini = Boolean(geminiKey);
    const available = getAvailableAiModels(hasGemini, hasGroq);
    res.json({
      configured: hasGemini || hasGroq,
      provider: hasGemini && hasGroq ? 'hybrid' : hasGemini ? 'gemini' : 'groq',
      providers: { gemini: hasGemini, groq: hasGroq },
      defaultModel: hasGemini ? LUX_GEMINI_MODEL : 'llama-3.3-70b-versatile',
      models: available,
    });
  });

  app.post('/api/ai/chat', jsonMiddleware, async (req, res) => {
    const groqKey = (process.env.GROQ_API_KEY || '').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const hasGroq = Boolean(groqKey);
    const hasGemini = Boolean(geminiKey);

    if (!hasGemini && !hasGroq) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: 'No server AI provider key is configured yet.',
      });
      return;
    }

    const body = req.body as {
      model?: unknown;
      messages?: unknown;
    } | null;

    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ ok: false, error: 'Provide at least one chat message.' });
      return;
    }

    const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';
    const sanitizedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const entry of body.messages.slice(-16)) {
      if (!entry || typeof entry !== 'object') continue;
      const item = entry as { role?: unknown; content?: unknown };
      const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
      const content = typeof item.content === 'string' ? item.content.trim().slice(0, 6000) : '';
      if (role && content) {
        sanitizedMessages.push({ role, content });
      }
    }

    if (sanitizedMessages.length === 0) {
      res.status(400).json({ ok: false, error: 'Message content cannot be empty.' });
      return;
    }

    const systemPrompt =
      'You are Lux AI, a crisp, helpful assistant inside Lux Unblocker. Give accurate, clear, well-structured answers without filler.';

    const callGroq = async (groqModel: string): Promise<{ reply: string; model: string }> => {
      const safeModel = GROQ_ALLOWED_MODELS.has(groqModel) ? groqModel : 'llama-3.3-70b-versatile';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: safeModel,
            temperature: 0.65,
            max_tokens: 1400,
            messages: [
              { role: 'system', content: systemPrompt },
              ...sanitizedMessages,
            ],
          }),
        });
        const data = (await upstream.json().catch(() => null)) as {
          choices?: Array<{ message?: { content?: string } }>;
          error?: { message?: string };
        } | null;
        if (!upstream.ok || !data) {
          throw new Error(data?.error?.message || `Groq API returned HTTP ${upstream.status}`);
        }
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (!reply) {
          throw new Error('Empty response from Groq.');
        }
        return { reply, model: safeModel };
      } finally {
        clearTimeout(timer);
      }
    };

    const callGemini = async (geminiModel?: string): Promise<{ reply: string; model: string }> => {
      const targetModel =
        geminiModel === 'gemini-4-hydrogen' ? 'gemini-4-hydrogen' : LUX_GEMINI_MODEL;
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const contents = sanitizedMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const response = await ai.models.generateContent({
        model: targetModel,
        contents,
        config:
          targetModel === 'gemini-4-hydrogen'
            ? {
                systemInstruction: systemPrompt,
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              }
            : {
                systemInstruction: systemPrompt,
              },
      });
      const reply = response.text?.trim();
      if (!reply) {
        throw new Error('Empty response from Gemini.');
      }
      return { reply, model: targetModel };
    };

    const plan = resolveAiExecutionPlan(requestedModel, hasGemini, hasGroq);

    try {
      if (plan.primaryProvider === 'gemini') {
        const result = await callGemini(plan.primaryModel);
        res.json({ ok: true, configured: true, ...result });
        return;
      }

      try {
        const result = await callGroq(plan.primaryModel);
        res.json({ ok: true, configured: true, ...result });
        return;
      } catch (groqErr) {
        const msg = groqErr instanceof Error ? groqErr.message.toLowerCase() : '';
        const isAuthErr = msg.includes('invalid api key') || msg.includes('401') || msg.includes('unauthorized');
        if (!isAuthErr && plan.fallbackGroqModel) {
          try {
            const retryResult = await callGroq(plan.fallbackGroqModel);
            res.json({ ok: true, configured: true, ...retryResult });
            return;
          } catch {
            // continue to Gemini fallback if available
          }
        }
        if (plan.fallbackToGemini) {
          const geminiResult = await callGemini(LUX_GEMINI_MODEL);
          res.json({ ok: true, configured: true, ...geminiResult });
          return;
        }
        throw groqErr;
      }
    } catch (err) {
      res.status(502).json({
        ok: false,
        configured: true,
        error: err instanceof Error ? err.message : 'AI request failed.',
      });
    }
  });

  // High-speed HTTP Range Streaming Media Relay (/api/media/stream?url=...) for Video & Audio
  app.all('/api/media/stream', async (req, res) => {
    applyCorsHeaders(res);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }

    try {
      const parsedTarget = await assertSafeExternalUrl(rawUrl);
      const forwardHeaders: Record<string, string> = {
        'User-Agent': BROWSER_USER_AGENT,
        Referer: `${parsedTarget.origin}/`,
      };
      if (typeof req.headers.range === 'string' && req.headers.range.trim()) {
        forwardHeaders['Range'] = req.headers.range;
      }
      if (typeof req.headers['if-range'] === 'string' && req.headers['if-range'].trim()) {
        forwardHeaders['If-Range'] = req.headers['if-range'];
      }

      const { response: upstream } = await fetchWithSafeRedirects(rawUrl, {
        method: req.method,
        headers: forwardHeaders,
        timeoutMs: 18000,
      });

      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', ct);
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(upstream.status);

      if (req.method === 'HEAD' || !upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream);
      req.on('close', () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      });
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      sendProxyError(res, err);
    }
  });

  // Safe caching image proxy for movie posters, backdrops & music album art
  const imageCache = new Map<string, { contentType: string; buf: Buffer; expiresAt: number }>();

  app.get('/api/media/image', async (req, res) => {
    applyCorsHeaders(res);
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const fallbackTitle =
      typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 32) : 'Lux Media';

    const renderFallbackSvg = () => {
      const safeTitle = fallbackTitle.replace(/[<>&"']/g, (ch) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ''),
      );
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="400" height="560">
  <defs>
    <radialGradient id="mg" cx="50%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#25221d"/>
      <stop offset="65%" stop-color="#0d0e13"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
  </defs>
  <rect width="400" height="560" fill="url(#mg)"/>
  <rect x="14" y="14" width="372" height="532" rx="12" fill="none" stroke="#FFFFFF" stroke-opacity="0.1"/>
  <text x="28" y="492" fill="#F5F3EF" font-family="system-ui, -apple-system, sans-serif" font-size="21" font-weight="700">${safeTitle}</text>
</svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(svg);
    };

    if (!rawUrl) {
      renderFallbackSvg();
      return;
    }

    const cached = imageCache.get(rawUrl);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(cached.buf);
      return;
    }

    try {
      const { response: upstream } = await fetchWithSafeRedirects(rawUrl, {
        method: 'GET',
        timeoutMs: 6500,
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!upstream.ok || !ct.startsWith('image/')) {
        renderFallbackSvg();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length < 400 || buf.length > 4_000_000) {
        renderFallbackSvg();
        return;
      }
      if (imageCache.size > 240) {
        const oldestKey = imageCache.keys().next().value;
        if (oldestKey) imageCache.delete(oldestKey);
      }
      imageCache.set(rawUrl, {
        contentType: ct,
        buf,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(buf);
    } catch {
      renderFallbackSvg();
    }
  });

  // Popular Movie Discovery Catalog (Stremio Cinemeta top 48 + genre/search + Archive fallback)
  interface DiscoverMovieEntry {
    id: string;
    imdbId: string;
    tmdbId: string;
    title: string;
    year: string;
    rating: string;
    runtime: string;
    genres: string[];
    genre: string;
    description: string;
    posterUrl: string;
    backdropUrl: string;
    trailerYtId: string;
    archiveId?: string;
    source: 'cinemeta' | 'archive';
  }

  const discoverMoviesCache = new Map<string, { items: DiscoverMovieEntry[]; expiresAt: number }>();

  const CINEMETA_GENRE_MAP: Record<string, string> = {
    popular: '',
    action: 'Action',
    'sci-fi': 'Sci-Fi',
    horror: 'Horror',
    animation: 'Animation',
    comedy: 'Comedy',
    thriller: 'Thriller',
  };

  app.get('/api/movies/discover', async (req, res) => {
    const rawCat = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'popular';
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';

    if (rawCat === 'archive' && !rawQ) {
      const archiveItems: DiscoverMovieEntry[] = FEATURED_PUBLIC_DOMAIN_MOVIES.map((m) => ({
        id: m.id,
        imdbId: m.imdbId || '',
        tmdbId: '',
        title: m.title,
        year: m.year,
        rating: 'Open',
        runtime: m.runtime,
        genres: m.genre.split('·').map((g) => g.trim()).filter(Boolean),
        genre: m.genre,
        description: m.description,
        posterUrl: m.posterUrl,
        backdropUrl: m.posterUrl,
        trailerYtId: '',
        archiveId: m.id,
        source: 'archive',
      }));
      res.json({ ok: true, source: 'archive', items: archiveItems });
      return;
    }

    const cacheKey = `${rawCat}::${rawQ.toLowerCase()}`;
    const cached = discoverMoviesCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ok: true, source: 'cinemeta', items: cached.items });
      return;
    }

    const genreParam = CINEMETA_GENRE_MAP[rawCat] ?? '';
    const upstreamUrl = rawQ
      ? `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(rawQ)}.json`
      : genreParam
        ? `https://v3-cinemeta.strem.io/catalog/movie/top/genre=${encodeURIComponent(genreParam)}.json`
        : 'https://v3-cinemeta.strem.io/catalog/movie/top.json';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const upstream = await fetch(upstreamUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Cinemeta HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as {
        metas?: Array<{
          id?: string;
          imdb_id?: string;
          moviedb_id?: number | string;
          name?: string;
          year?: string | number;
          releaseInfo?: string;
          imdbRating?: string;
          runtime?: string;
          genres?: string[];
          genre?: string[];
          description?: string;
          poster?: string;
          background?: string;
          trailerStreams?: Array<{ ytId?: string }>;
          trailers?: Array<{ source?: string }>;
        }>;
      };

      const metas = (data.metas ?? []).slice(0, 49);
      const items: DiscoverMovieEntry[] = metas
        .filter((m) => m && (m.name || m.id))
        .map((m) => {
          const imdbId = String(m.imdb_id || m.id || '').trim();
          const tmdbId = m.moviedb_id ? String(m.moviedb_id).trim() : '';
          const title = String(m.name || imdbId).trim();
          const genres = Array.isArray(m.genres)
            ? m.genres.filter(Boolean)
            : Array.isArray(m.genre)
              ? m.genre.filter(Boolean)
              : [];
          const rawPoster =
            typeof m.poster === 'string' && m.poster.startsWith('http')
              ? m.poster.replace('/poster/small/', '/poster/medium/')
              : imdbId.startsWith('tt')
                ? `https://images.metahub.space/poster/medium/${encodeURIComponent(imdbId)}/img`
                : '';
          const rawBackdrop =
            typeof m.background === 'string' && m.background.startsWith('http')
              ? m.background
              : rawPoster;
          const trailerYtId =
            m.trailerStreams?.[0]?.ytId || m.trailers?.[0]?.source || '';
          const yearStr = String(m.year || m.releaseInfo || '').slice(0, 12);

          return {
            id: imdbId || tmdbId || title,
            imdbId,
            tmdbId,
            title,
            year: yearStr || 'New',
            rating: m.imdbRating ? String(m.imdbRating) : '7.4',
            runtime: m.runtime ? String(m.runtime) : 'Feature',
            genres,
            genre: genres.slice(0, 3).join(' · ') || 'Cinema',
            description: String(m.description || 'Popular feature film available across Lux theater servers.')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 340),
            posterUrl: rawPoster
              ? `/api/media/image?url=${encodeURIComponent(rawPoster)}&title=${encodeURIComponent(title)}`
              : `/api/media/image?title=${encodeURIComponent(title)}`,
            backdropUrl: rawBackdrop
              ? `/api/media/image?url=${encodeURIComponent(rawBackdrop)}&title=${encodeURIComponent(title)}`
              : '',
            trailerYtId: String(trailerYtId || '').replace(/[^a-zA-Z0-9_-]/g, ''),
            source: 'cinemeta',
          };
        });

      if (items.length > 0) {
        discoverMoviesCache.set(cacheKey, {
          items,
          expiresAt: Date.now() + 15 * 60 * 1000,
        });
      }

      res.json({ ok: true, source: 'cinemeta', items });
    } catch {
      const lowered = rawQ.toLowerCase();
      const filteredArchive = FEATURED_PUBLIC_DOMAIN_MOVIES.filter((m) =>
        lowered
          ? m.title.toLowerCase().includes(lowered) || m.genre.toLowerCase().includes(lowered)
          : true,
      ).map((m) => ({
        id: m.id,
        imdbId: m.imdbId || '',
        tmdbId: '',
        title: m.title,
        year: m.year,
        rating: 'Open',
        runtime: m.runtime,
        genres: m.genre.split('·').map((g) => g.trim()).filter(Boolean),
        genre: m.genre,
        description: m.description,
        posterUrl: m.posterUrl,
        backdropUrl: m.posterUrl,
        trailerYtId: '',
        archiveId: m.id,
        source: 'archive' as const,
      }));
      res.json({ ok: true, source: 'archive-fallback', items: filteredArchive });
    } finally {
      clearTimeout(timer);
    }
  });

  // Legal Free Cinema Catalog & Stream Resolver (Internet Archive)
  app.get('/api/movies/catalog', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (!rawQ) {
      res.json({ ok: true, source: 'featured', items: FEATURED_PUBLIC_DOMAIN_MOVIES });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const cleanTerm = rawQ.replace(/[^a-zA-Z0-9\s\-_]/g, ' ').trim();
      if (!cleanTerm) {
        res.json({ ok: true, source: 'featured', items: FEATURED_PUBLIC_DOMAIN_MOVIES });
        return;
      }

      const searchQuery = `(${cleanTerm}) AND (collection:opensource_movies OR collection:feature_films OR collection:blenderfoundation OR collection:SciFi_Horror OR collection:animationandcartoons) AND mediatype:movies`;
      const apiUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
        searchQuery,
      )}&fl[]=identifier,title,year,description,subject,runtime&sort[]=downloads+desc&rows=28&page=1&output=json`;

      const upstream = await fetch(apiUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Archive HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string;
            year?: string | number;
            runtime?: string;
            description?: string | string[];
            subject?: string | string[];
          }>;
        };
      };

      const docs = data.response?.docs ?? [];
      const items: ArchiveMovieItem[] = docs
        .filter((d) => typeof d.identifier === 'string' && /^[a-zA-Z0-9._-]+$/.test(d.identifier))
        .map((d) => {
          const id = d.identifier as string;
          const descRaw = Array.isArray(d.description) ? d.description[0] : d.description;
          const cleanDesc = String(descRaw || 'Public domain archive feature film.')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 180);
          const subj = Array.isArray(d.subject) ? d.subject[0] : d.subject;
          return {
            id,
            title: String(d.title || id).trim(),
            year: d.year ? String(d.year) : 'Classic',
            runtime: d.runtime ? String(d.runtime) : 'Full Film',
            genre: subj ? String(subj).split(';')[0].trim().slice(0, 28) : 'Public Domain',
            category: 'Classics',
            description: cleanDesc,
            posterUrl: `/api/movies/poster?id=${encodeURIComponent(id)}`,
          };
        });

      res.json({ ok: true, source: 'archive', items });
    } catch {
      const lowered = rawQ.toLowerCase();
      const filtered = FEATURED_PUBLIC_DOMAIN_MOVIES.filter(
        (m) =>
          m.title.toLowerCase().includes(lowered) ||
          m.genre.toLowerCase().includes(lowered),
      );
      res.json({ ok: true, source: 'featured-fallback', items: filtered });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/movies/stream', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid movie identifier' });
      return;
    }

    const featured = FEATURED_PUBLIC_DOMAIN_MOVIES.find((m) => m.id === id);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const metaUrl = `https://archive.org/metadata/${encodeURIComponent(id)}`;
      const upstream = await fetch(metaUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Metadata HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        metadata?: {
          title?: string;
          description?: string | string[];
          year?: string | number;
          runtime?: string;
        };
        files?: Array<{ name?: string; format?: string; size?: string }>;
      };

      const files = data.files ?? [];
      const mp4Candidate =
        files.find((f) => f.name && /\.mp4$/i.test(f.name) && f.format === 'MPEG4') ||
        files.find((f) => f.name && /\.mp4$/i.test(f.name)) ||
        files.find((f) => f.name && /\.(webm|ogv)$/i.test(f.name));

      const rawUpstreamMedia = mp4Candidate?.name
        ? `https://archive.org/download/${encodeURIComponent(id)}/${mp4Candidate.name
            .split('/')
            .map(encodeURIComponent)
            .join('/')}`
        : '';

      const videoUrl = rawUpstreamMedia
        ? `/api/media/stream?url=${encodeURIComponent(rawUpstreamMedia)}`
        : '';

      const descRaw = Array.isArray(data.metadata?.description)
        ? data.metadata?.description[0]
        : data.metadata?.description;

      res.json({
        ok: true,
        id,
        title: String(featured?.title || data.metadata?.title || id),
        year: featured?.year || (data.metadata?.year ? String(data.metadata.year) : ''),
        runtime: featured?.runtime || (data.metadata?.runtime ? String(data.metadata.runtime) : ''),
        imdbId: featured?.imdbId || '',
        description:
          featured?.description ||
          String(descRaw || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 320),
        videoUrl,
        embedUrl: `/gw/https/archive.org/embed/${encodeURIComponent(id)}`,
        posterUrl: `/api/movies/poster?id=${encodeURIComponent(id)}`,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to resolve stream',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/movies/poster', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
      res.status(400).end();
      return;
    }

    const featured = FEATURED_PUBLIC_DOMAIN_MOVIES.find((m) => m.id === id);
    const escapeXml = (s: string) =>
      s.replace(/[<>&"']/g, (ch) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ''),
      );

    const renderObsidianPoster = () => {
      const title = escapeXml((featured?.title || id.replace(/[_-]+/g, ' ')).slice(0, 30));
      const meta = escapeXml(
        featured ? `${featured.year} · ${featured.genre}` : 'OPEN ARCHIVE CINEMA',
      );
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 620" width="420" height="620">
  <defs>
    <radialGradient id="g" cx="50%" cy="28%" r="65%">
      <stop offset="0%" stop-color="#27241e"/>
      <stop offset="62%" stop-color="#0d0e13"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
  </defs>
  <rect width="420" height="620" fill="url(#g)"/>
  <rect x="16" y="16" width="388" height="588" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.1"/>
  <circle cx="210" cy="235" r="76" fill="none" stroke="#EDE6DA" stroke-opacity="0.16" stroke-width="1.5"/>
  <polygon points="196,208 242,235 196,262" fill="#EDE6DA" fill-opacity="0.65"/>
  <text x="34" y="510" fill="#F5F3EF" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.02em">${title}</text>
  <text x="34" y="544" fill="#9E9B94" font-family="ui-monospace, monospace" font-size="13" letter-spacing="0.06em">${meta}</text>
</svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(svg);
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(`https://archive.org/services/img/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (
        upstream.ok &&
        !upstream.url.includes('notfound') &&
        ct.startsWith('image/')
      ) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.length >= 1200) {
          res.setHeader('Content-Type', ct);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.status(200).send(buf);
          return;
        }
      }

      // Secondary check: look for a real JPG/PNG frame inside metadata files (e.g. SCP Overlord)
      const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (metaRes.ok) {
        const metaData = (await metaRes.json()) as {
          files?: Array<{ name?: string }>;
        };
        const coverFile = (metaData.files ?? []).find(
          (f) => f.name && /\.(jpg|jpeg|png)$/i.test(f.name) && !/notfound/i.test(f.name),
        );
        if (coverFile?.name) {
          const encodedFile = coverFile.name.split('/').map(encodeURIComponent).join('/');
          const fileRes = await fetch(
            `https://archive.org/download/${encodeURIComponent(id)}/${encodedFile}`,
            { signal: controller.signal, headers: { 'User-Agent': BROWSER_USER_AGENT } },
          );
          const fileCt = (fileRes.headers.get('content-type') || '').toLowerCase();
          if (fileRes.ok && fileCt.startsWith('image/')) {
            const fileBuf = Buffer.from(await fileRes.arrayBuffer());
            if (fileBuf.length >= 1200) {
              res.setHeader('Content-Type', fileCt);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.status(200).send(fileBuf);
              return;
            }
          }
        }
      }
      renderObsidianPoster();
    } catch {
      renderObsidianPoster();
    } finally {
      clearTimeout(timer);
    }
  });

  // Modern Popular Music Catalog (Deezer Top Charts + Audius Full Tracks + Internet Archive)
  const musicChartCache = new Map<string, { items: ArchiveMusicItem[]; expiresAt: number }>();

  async function resolveAudiusApiHost(): Promise<string> {
    try {
      const res = await fetch('https://api.audius.co', {
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      const data = (await res.json()) as { data?: string[] };
      const host = data.data?.find((u) => typeof u === 'string' && u.startsWith('https://'));
      return host ? host.replace(/\/+$/, '') : 'https://discoveryprovider.audius.co';
    } catch {
      return 'https://discoveryprovider.audius.co';
    }
  }

  function formatDurationLabel(sec?: number): string {
    if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  }

  app.get('/api/music/catalog', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const rawSource = typeof req.query.source === 'string' ? req.query.source.trim().toLowerCase() : 'popular';

    if (rawSource === 'archive' && !rawQ) {
      res.json({ ok: true, source: 'archive', items: FEATURED_OPEN_MUSIC });
      return;
    }

    const cacheKey = `${rawSource}::${rawQ.toLowerCase()}`;
    const cached = musicChartCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ ok: true, source: rawSource, items: cached.items });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      if (rawSource === 'trending') {
        const host = await resolveAudiusApiHost();
        const url = rawQ
          ? `${host}/v1/tracks/search?query=${encodeURIComponent(rawQ)}&app_name=LuxPortal&limit=42`
          : `${host}/v1/tracks/trending?app_name=LuxPortal&limit=42`;
        const upstream = await fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US,en;q=0.9' },
        });
        if (!upstream.ok) throw new Error(`Audius HTTP ${upstream.status}`);
        const payload = (await upstream.json()) as {
          data?: Array<{
            id?: string;
            title?: string;
            genre?: string;
            duration?: number;
            play_count?: number;
            release_date?: string;
            description?: string;
            user?: { name?: string };
            artwork?: { '480x480'?: string; '150x150'?: string };
            stream?: { url?: string };
          }>;
        };
        const items = (payload.data ?? [])
          .filter((t) => t?.id && t?.title)
          .map((t) => {
            const art = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';
            const yr = t.release_date ? String(t.release_date).slice(0, 4) : '2026';
            const dur = formatDurationLabel(t.duration);
            return {
              id: `au:${t.id}`,
              title: String(t.title).trim(),
              artist: String(t.user?.name || 'Audius Artist').trim(),
              year: dur ? `${yr} · ${dur}` : yr,
              genre: String(t.genre || 'Trending').trim(),
              category: 'Featured' as const,
              description: String(
                t.description || `Full-length streaming track by ${t.user?.name || 'Audius Artist'} (${(t.play_count || 0).toLocaleString()} plays).`,
              )
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 220),
              coverUrl: art
                ? `/api/media/image?url=${encodeURIComponent(art)}&title=${encodeURIComponent(String(t.title))}`
                : `/api/media/image?title=${encodeURIComponent(String(t.title))}`,
              streamUrl: t.stream?.url
                ? `/api/media/stream?url=${encodeURIComponent(t.stream.url)}`
                : `/api/media/stream?url=${encodeURIComponent(`${host}/v1/tracks/${encodeURIComponent(String(t.id))}/stream?app_name=LuxPortal`)}`,
            };
          });

        if (items.length > 0) {
          musicChartCache.set(cacheKey, { items, expiresAt: Date.now() + 10 * 60 * 1000 });
        }
        res.json({ ok: true, source: 'audius', items });
        return;
      }

      if (rawSource === 'popular') {
        const dzUrl = rawQ
          ? `https://api.deezer.com/search?q=${encodeURIComponent(rawQ)}&limit=45`
          : 'https://api.deezer.com/chart/0/tracks?limit=45';
        const upstream = await fetch(dzUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent': BROWSER_USER_AGENT,
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        if (!upstream.ok) throw new Error(`Deezer HTTP ${upstream.status}`);
        const payload = (await upstream.json()) as {
          data?: Array<{
            id?: number | string;
            title?: string;
            title_short?: string;
            duration?: number;
            preview?: string;
            position?: number;
            artist?: { name?: string };
            album?: { id?: number | string; title?: string; cover_big?: string; cover_medium?: string };
          }>;
        };
        const items = (payload.data ?? [])
          .filter((t) => t?.id && t?.title && t?.preview)
          .map((t, idx) => {
            const cover = t.album?.cover_big || t.album?.cover_medium || '';
            const albumId = t.album?.id ? String(t.album.id) : '';
            const rankStr = t.position ? `#${t.position} Chart` : `#${idx + 1} Hit`;
            return {
              id: `dz:${t.id}:${albumId}`,
              title: String(t.title_short || t.title).trim(),
              artist: String(t.artist?.name || 'Chart Artist').trim(),
              year: rawQ ? formatDurationLabel(t.duration) || 'Single' : rankStr,
              genre: t.album?.title ? String(t.album.title).slice(0, 28) : 'Popular Hits',
              category: 'Featured' as const,
              description: `${t.title} by ${t.artist?.name || 'Artist'} — From ${t.album?.title || 'Top Charts'} (${formatDurationLabel(t.duration) || 'Single'}).`,
              coverUrl: cover
                ? `/api/media/image?url=${encodeURIComponent(cover)}&title=${encodeURIComponent(String(t.title))}`
                : `/api/media/image?title=${encodeURIComponent(String(t.title))}`,
              previewUrl: t.preview ? `/api/media/stream?url=${encodeURIComponent(t.preview)}` : '',
            };
          });

        if (items.length > 0) {
          musicChartCache.set(cacheKey, { items, expiresAt: Date.now() + 10 * 60 * 1000 });
        }
        res.json({ ok: true, source: 'deezer', items });
        return;
      }

      const cleanTerm = rawQ.replace(/[^a-zA-Z0-9\s\-_]/g, ' ').trim();
      if (!cleanTerm) {
        res.json({ ok: true, source: 'archive', items: FEATURED_OPEN_MUSIC });
        return;
      }

      const searchQuery = `(${cleanTerm}) AND (collection:netlabels OR collection:freemusicarchive OR subject:electronic OR subject:lofi OR subject:jazz OR subject:soundtrack) AND mediatype:audio`;
      const apiUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
        searchQuery,
      )}&fl[]=identifier,title,creator,year,subject,description&sort[]=downloads+desc&rows=28&page=1&output=json`;

      const upstream = await fetch(apiUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Archive HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        response?: {
          docs?: Array<{
            identifier?: string;
            title?: string;
            creator?: string | string[];
            year?: string | number;
            subject?: string | string[];
            description?: string | string[];
          }>;
        };
      };

      const docs = data.response?.docs ?? [];
      const items: ArchiveMusicItem[] = docs
        .filter((d) => typeof d.identifier === 'string' && /^[a-zA-Z0-9._-]+$/.test(d.identifier))
        .map((d) => {
          const id = d.identifier as string;
          const descRaw = Array.isArray(d.description) ? d.description[0] : d.description;
          const creatorRaw = Array.isArray(d.creator) ? d.creator[0] : d.creator;
          const subj = Array.isArray(d.subject) ? d.subject[0] : d.subject;
          return {
            id,
            title: String(d.title || id).trim(),
            artist: String(creatorRaw || 'Open Archive Artist').trim().slice(0, 48),
            year: d.year ? String(d.year) : 'Archive',
            genre: subj ? String(subj).split(';')[0].trim().slice(0, 26) : 'Open Audio',
            category: 'Featured',
            description: String(descRaw || 'Open Creative Commons archive release.')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 180),
            coverUrl: `/api/music/cover?id=${encodeURIComponent(id)}`,
          };
        });

      res.json({ ok: true, source: 'archive', items });
    } catch {
      const lowered = rawQ.toLowerCase();
      const filtered = FEATURED_OPEN_MUSIC.filter((m) =>
        lowered
          ? m.title.toLowerCase().includes(lowered) ||
            m.artist.toLowerCase().includes(lowered) ||
            m.genre.toLowerCase().includes(lowered)
          : true,
      );
      res.json({ ok: true, source: 'featured-fallback', items: filtered });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/music/stream', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._:-]+$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid audio identifier' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      // Deezer track + album queue resolution (dz:<trackId>:<albumId>)
      if (id.startsWith('dz:')) {
        const [, trackId, albumId] = id.split(':');
        const trackRes = await fetch(`https://api.deezer.com/track/${encodeURIComponent(trackId)}`, {
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US,en;q=0.9' },
        });
        if (!trackRes.ok) throw new Error(`Deezer track HTTP ${trackRes.status}`);
        const trackData = (await trackRes.json()) as {
          id?: number;
          title?: string;
          duration?: number;
          preview?: string;
          release_date?: string;
          artist?: { name?: string };
          album?: { id?: number; title?: string; cover_big?: string };
        };

        const coverUrlRaw = trackData.album?.cover_big || '';
        const resolvedCover = coverUrlRaw
          ? `/api/media/image?url=${encodeURIComponent(coverUrlRaw)}&title=${encodeURIComponent(trackData.title || 'Track')}`
          : `/api/media/image?title=${encodeURIComponent(trackData.title || 'Track')}`;

        const resolvedAlbumId = albumId || (trackData.album?.id ? String(trackData.album.id) : '');
        const tracks: Array<{ index: number; title: string; length: string; audioUrl: string }> = [];

        if (trackData.preview) {
          tracks.push({
            index: 0,
            title: trackData.title || 'Selected Track',
            length: formatDurationLabel(trackData.duration),
            audioUrl: `/api/media/stream?url=${encodeURIComponent(trackData.preview)}`,
          });
        }

        if (resolvedAlbumId) {
          try {
            const albumTracksRes = await fetch(
              `https://api.deezer.com/album/${encodeURIComponent(resolvedAlbumId)}/tracks?limit=15`,
              {
                signal: controller.signal,
                headers: { 'User-Agent': BROWSER_USER_AGENT, 'Accept-Language': 'en-US,en;q=0.9' },
              },
            );
            if (albumTracksRes.ok) {
              const albumTracksData = (await albumTracksRes.json()) as {
                data?: Array<{ id?: number; title?: string; duration?: number; preview?: string }>;
              };
              for (const tr of albumTracksData.data ?? []) {
                if (!tr.preview || String(tr.id) === trackId) continue;
                tracks.push({
                  index: tracks.length,
                  title: tr.title || `Track ${tracks.length + 1}`,
                  length: formatDurationLabel(tr.duration),
                  audioUrl: `/api/media/stream?url=${encodeURIComponent(tr.preview)}`,
                });
              }
            }
          } catch {
            // single track is still playable
          }
        }

        if (tracks.length === 0) {
          res.status(404).json({ ok: false, error: 'No playable preview stream returned for this track.' });
          return;
        }

        res.json({
          ok: true,
          id,
          title: trackData.album?.title || trackData.title || 'Top Hit',
          artist: trackData.artist?.name || 'Chart Artist',
          year: trackData.release_date ? trackData.release_date.slice(0, 4) : 'Popular Charts',
          genre: 'Popular Hits',
          coverUrl: resolvedCover,
          tracks,
        });
        return;
      }

      // Audius full-length track resolution (au:<trackId>)
      if (id.startsWith('au:')) {
        const trackId = id.slice(3);
        const host = await resolveAudiusApiHost();
        const trackRes = await fetch(
          `${host}/v1/tracks/${encodeURIComponent(trackId)}?app_name=LuxPortal`,
          {
            signal: controller.signal,
            headers: { 'User-Agent': BROWSER_USER_AGENT },
          },
        );
        if (!trackRes.ok) throw new Error(`Audius track HTTP ${trackRes.status}`);
        const payload = (await trackRes.json()) as {
          data?: {
            id?: string;
            title?: string;
            genre?: string;
            duration?: number;
            release_date?: string;
            user?: { name?: string };
            artwork?: { '480x480'?: string; '150x150'?: string };
            stream?: { url?: string };
          };
        };
        const t = payload.data;
        if (!t?.title) {
          res.status(404).json({ ok: false, error: 'Audius track unavailable.' });
          return;
        }
        const rawStream =
          t.stream?.url ||
          `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=LuxPortal`;
        const art = t.artwork?.['480x480'] || t.artwork?.['150x150'] || '';

        res.json({
          ok: true,
          id,
          title: t.title,
          artist: t.user?.name || 'Audius Artist',
          year: t.release_date ? t.release_date.slice(0, 4) : '2026',
          genre: t.genre || 'Trending',
          coverUrl: art
            ? `/api/media/image?url=${encodeURIComponent(art)}&title=${encodeURIComponent(t.title)}`
            : `/api/media/image?title=${encodeURIComponent(t.title)}`,
          tracks: [
            {
              index: 0,
              title: t.title,
              length: formatDurationLabel(t.duration),
              audioUrl: `/api/media/stream?url=${encodeURIComponent(rawStream)}`,
            },
          ],
        });
        return;
      }

      const featured = FEATURED_OPEN_MUSIC.find((m) => m.id === id);
      const metaUrl = `https://archive.org/metadata/${encodeURIComponent(id)}`;
      const upstream = await fetch(metaUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (!upstream.ok) {
        throw new Error(`Metadata HTTP ${upstream.status}`);
      }

      const data = (await upstream.json()) as {
        metadata?: {
          title?: string;
          creator?: string | string[];
          year?: string | number;
          description?: string | string[];
        };
        files?: Array<{ name?: string; title?: string; track?: string; length?: string; format?: string }>;
      };

      const files = data.files ?? [];
      const audioFiles = files.filter(
        (f) => f.name && /\.(mp3|ogg|m4a|flac)$/i.test(f.name),
      );
      const mp3Tracks = audioFiles.filter((f) => /\.mp3$/i.test(f.name || ''));
      const chosenTracks = (mp3Tracks.length > 0 ? mp3Tracks : audioFiles).slice(0, 24);

      const tracks = chosenTracks.map((f, index) => {
        const fileName = f.name as string;
        const upstreamTrackUrl = `https://archive.org/download/${encodeURIComponent(id)}/${fileName
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`;
        const fallbackTitle = fileName
          .split('/')
          .pop()
          ?.replace(/\.(mp3|ogg|m4a|flac)$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        return {
          index,
          title: (f.title || fallbackTitle || `Track ${index + 1}`).trim(),
          length: f.length || '',
          audioUrl: `/api/media/stream?url=${encodeURIComponent(upstreamTrackUrl)}`,
        };
      });

      if (tracks.length === 0) {
        res.status(404).json({ ok: false, error: 'No playable audio tracks found for this release.' });
        return;
      }

      const creatorRaw = Array.isArray(data.metadata?.creator)
        ? data.metadata?.creator[0]
        : data.metadata?.creator;

      res.json({
        ok: true,
        id,
        title: String(featured?.title || data.metadata?.title || id),
        artist: String(featured?.artist || creatorRaw || 'Open Archive Artist'),
        year: featured?.year || (data.metadata?.year ? String(data.metadata.year) : ''),
        genre: featured?.genre || 'Open Audio',
        coverUrl: `/api/music/cover?id=${encodeURIComponent(id)}`,
        tracks,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to resolve audio release',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/music/cover', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!id || !/^[a-zA-Z0-9._-]+$/.test(id)) {
      res.status(400).end();
      return;
    }

    const featured = FEATURED_OPEN_MUSIC.find((m) => m.id === id);
    const escapeXml = (s: string) =>
      s.replace(/[<>&"']/g, (ch) =>
        ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[ch] || ''),
      );

    const renderObsidianVinylCover = () => {
      const title = escapeXml((featured?.title || id.replace(/[_-]+/g, ' ')).slice(0, 26));
      const artist = escapeXml((featured?.artist || 'LUX AUDIO').slice(0, 28));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
  <defs>
    <radialGradient id="vg" cx="50%" cy="42%" r="60%">
      <stop offset="0%" stop-color="#2a2620"/>
      <stop offset="65%" stop-color="#0d0e13"/>
      <stop offset="100%" stop-color="#050507"/>
    </radialGradient>
  </defs>
  <rect width="500" height="500" fill="url(#vg)"/>
  <circle cx="250" cy="215" r="115" fill="#070709" stroke="#FFFFFF" stroke-opacity="0.1"/>
  <circle cx="250" cy="215" r="82" fill="none" stroke="#EDE6DA" stroke-opacity="0.12"/>
  <circle cx="250" cy="215" r="42" fill="#EDE6DA" fill-opacity="0.14"/>
  <circle cx="250" cy="215" r="10" fill="#050507"/>
  <text x="36" y="422" fill="#F5F3EF" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.02em">${title}</text>
  <text x="36" y="454" fill="#9E9B94" font-family="ui-monospace, monospace" font-size="14" letter-spacing="0.06em">${artist}</text>
</svg>`;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(svg);
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      // If featured entry names an exact crisp cover file, try it first
      if (featured?.coverFile) {
        const encodedCover = featured.coverFile.split('/').map(encodeURIComponent).join('/');
        const directRes = await fetch(
          `https://archive.org/download/${encodeURIComponent(id)}/${encodedCover}`,
          { signal: controller.signal, headers: { 'User-Agent': BROWSER_USER_AGENT } },
        );
        const directCt = (directRes.headers.get('content-type') || '').toLowerCase();
        if (directRes.ok && directCt.startsWith('image/')) {
          const directBuf = Buffer.from(await directRes.arrayBuffer());
          if (directBuf.length >= 1200) {
            res.setHeader('Content-Type', directCt);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.status(200).send(directBuf);
            return;
          }
        }
      }

      const upstream = await fetch(`https://archive.org/services/img/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (
        upstream.ok &&
        !upstream.url.includes('notfound') &&
        ct.startsWith('image/')
      ) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.length >= 1200) {
          res.setHeader('Content-Type', ct);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          res.status(200).send(buf);
          return;
        }
      }

      // Search metadata for any embedded jpg/png album artwork
      const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_USER_AGENT },
      });
      if (metaRes.ok) {
        const metaData = (await metaRes.json()) as {
          files?: Array<{ name?: string }>;
        };
        const imgFile =
          (metaData.files ?? []).find(
            (f) => f.name && /\.(jpg|jpeg)$/i.test(f.name) && !/^__ia_thumb/i.test(f.name) && !/_thumb/i.test(f.name),
          ) ||
          (metaData.files ?? []).find(
            (f) => f.name && /(cover|front|folder|album).*\.(jpg|jpeg|png)$/i.test(f.name),
          );
        if (imgFile?.name) {
          const encodedImg = imgFile.name.split('/').map(encodeURIComponent).join('/');
          const imgRes = await fetch(
            `https://archive.org/download/${encodeURIComponent(id)}/${encodedImg}`,
            { signal: controller.signal, headers: { 'User-Agent': BROWSER_USER_AGENT } },
          );
          const imgCt = (imgRes.headers.get('content-type') || '').toLowerCase();
          if (imgRes.ok && imgCt.startsWith('image/')) {
            const imgBuf = Buffer.from(await imgRes.arrayBuffer());
            if (imgBuf.length >= 1200) {
              res.setHeader('Content-Type', imgCt);
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.status(200).send(imgBuf);
              return;
            }
          }
        }
      }

      renderObsidianVinylCover();
    } catch {
      renderObsidianVinylCover();
    } finally {
      clearTimeout(timer);
    }
  });

  // CORS Preflights for /api/proxy and /gw/*
  app.options(['/api/proxy', '/gw', '/gw/*'], (_req, res) => {
    applyCorsHeaders(res);
    res.status(204).end();
  });

  // Built-in CORS & HTML Proxy Relay endpoint
  app.all('/api/proxy', rawBodyMiddleware, async (req, res) => {
    applyCorsHeaders(res);
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url query parameter' });
      return;
    }

    try {
      const parsedInitial = await assertSafeExternalUrl(rawUrl);
      const reqBody = Buffer.isBuffer(req.body) ? req.body : undefined;
      const { response: upstream, finalUrl } = await fetchWithSafeRedirects(rawUrl, {
        method: req.method,
        headers: buildForwardHeaders(
          req,
          parsedInitial,
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        ),
        body: reqBody,
        timeoutMs: 20000,
      });

      const contentType =
        upstream.headers.get('content-type') || 'text/html; charset=utf-8';
      const buffer = Buffer.from(await upstream.arrayBuffer());

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Lux-Proxy', '1');
      res.setHeader('X-Lux-Final-Url', finalUrl);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err) {
      sendProxyError(res, err);
    }
  });

  // Full Same-Origin Reverse Proxy Gateway (/gw/<scheme>/<host>/<path>)
  app.use('/gw', rawBodyMiddleware, async (req, res) => {
    let targetUrlRaw = decodeGatewayPath(req.originalUrl);
    if (!targetUrlRaw) {
      applyCorsHeaders(res);
      res.status(400).json({ error: 'Malformed gateway target path' });
      return;
    }

    // Re-anchor leaked localhost gateway targets using Referer's upstream origin
    try {
      const parsedTarget = new URL(targetUrlRaw);
      if (parsedTarget.hostname === 'localhost' || parsedTarget.hostname === '127.0.0.1') {
        const referer = req.get('referer') || '';
        const refMatch = referer.match(/\/gw\/(https?)\/([^/?#]+)/i);
        if (refMatch) {
          targetUrlRaw = `${refMatch[1].toLowerCase()}://${refMatch[2]}${parsedTarget.pathname}${parsedTarget.search}${parsedTarget.hash}`;
        }
      }
    } catch {
      // ignore
    }

    await handleGatewayProxyRequest(req, res, targetUrlRaw);
  });

  // Catch unrewritten root-relative requests originating from a /gw/ iframe (e.g., /cdn-cgi/, /404, dynamic import())
  app.use(rawBodyMiddleware, async (req, res, next) => {
    if (isInternalLuxPath(req.path)) {
      next();
      return;
    }

    const referer = req.get('referer') || '';
    const refMatch = referer.match(/\/gw\/(https?)\/([^/?#]+)/i);
    if (!refMatch) {
      next();
      return;
    }

    const scheme = refMatch[1].toLowerCase();
    const host = refMatch[2];
    const dest = (req.get('sec-fetch-dest') || '').toLowerCase();
    const accept = (req.get('accept') || '').toLowerCase();

    if (
      req.method === 'GET' &&
      (dest === 'iframe' || dest === 'document' || accept.includes('text/html'))
    ) {
      res.redirect(307, `/gw/${scheme}/${host}${req.originalUrl}`);
      return;
    }

    const targetUrl = `${scheme}://${host}${req.originalUrl}`;
    await handleGatewayProxyRequest(req, res, targetUrl);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lux Unblocker server listening on http://0.0.0.0:${PORT}`);
  });

  // WebSocket reverse tunnel for Discord Gateway and real-time sites (/api/ws?url=wss://...)
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', async (req, socket, head) => {
    try {
      const parsedReqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
      if (parsedReqUrl.pathname !== '/api/ws') {
        socket.destroy();
        return;
      }

      const rawWsTarget = parsedReqUrl.searchParams.get('url')?.trim() || '';
      if (!/^wss?:\/\//i.test(rawWsTarget)) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }

      const httpEquivalent = rawWsTarget.replace(/^ws/i, 'http');
      const safeTarget = await assertSafeExternalUrl(httpEquivalent);

      const rawOriginParam = parsedReqUrl.searchParams.get('origin')?.trim() || '';
      let upstreamOrigin = safeTarget.origin;
      if (rawOriginParam) {
        try {
          const parsedOrigin = new URL(rawOriginParam);
          if (parsedOrigin.protocol === 'http:' || parsedOrigin.protocol === 'https:') {
            upstreamOrigin = parsedOrigin.origin;
          }
        } catch {
          // keep safeTarget.origin
        }
      }

      const protocolHeader = req.headers['sec-websocket-protocol'];
      const subprotocols =
        typeof protocolHeader === 'string' && protocolHeader.trim()
          ? protocolHeader.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined;

      const upstreamWs = new WebSocket(rawWsTarget, subprotocols, {
        headers: {
          Origin: upstreamOrigin,
          'User-Agent': BROWSER_USER_AGENT,
        },
        handshakeTimeout: 10000,
      });

      let upgraded = false;

      upstreamWs.once('open', () => {
        upgraded = true;
        wss.handleUpgrade(req, socket, head, (clientWs) => {
          clientWs.on('message', (data, isBinary) => {
            if (upstreamWs.readyState === WebSocket.OPEN) {
              upstreamWs.send(data, { binary: isBinary });
            }
          });

          upstreamWs.on('message', (data, isBinary) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(data, { binary: isBinary });
            }
          });

          clientWs.on('close', (code, reason) => {
            if (
              upstreamWs.readyState === WebSocket.OPEN ||
              upstreamWs.readyState === WebSocket.CONNECTING
            ) {
              upstreamWs.close(sanitizeWsCloseCode(code), reason.toString());
            }
          });

          upstreamWs.on('close', (code, reason) => {
            if (
              clientWs.readyState === WebSocket.OPEN ||
              clientWs.readyState === WebSocket.CONNECTING
            ) {
              clientWs.close(sanitizeWsCloseCode(code), reason.toString());
            }
          });

          clientWs.on('error', () => {
            upstreamWs.terminate();
          });

          upstreamWs.on('error', () => {
            clientWs.terminate();
          });
        });
      });

      upstreamWs.once('unexpected-response', () => {
        if (!upgraded && !socket.destroyed) {
          socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
          socket.destroy();
        }
      });

      upstreamWs.once('error', () => {
        if (!upgraded && !socket.destroyed) {
          socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
          socket.destroy();
        }
      });
    } catch {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
