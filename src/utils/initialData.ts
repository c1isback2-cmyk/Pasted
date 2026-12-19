import { PasteItem, UserProfile } from '../types';

export const INITIAL_PASTES: PasteItem[] = [
  // Pinned Pastes
  {
    id: '0x1_timgioh',
    title: '0x1 timgioh',
    content: `Nome: Tim Gioh
Aliases: 0x1, timgioh, tg_ops
Telegram: @timgioh
Discord: timgioh#0001 (ID: 88471928374829102)
Status: Verified archive
Notes: Automated OSINT dossier archive for developer references.`,
    commentsCount: 0,
    views: 403,
    author: 'ca',
    authorRank: 'Elite',
    addedDate: 'Sep 26, 2026',
    createdAt: '2026-09-26T08:00:00Z',
    isPinned: true,
    pinColor: 'orange',
    mimeType: 'text/plain',
  },
  {
    id: 'flaw',
    title: 'Flaw',
    content: `[ ARCHIVE RECORD: FLAW ]
Reference: #88921-X
Target: Network Infrastructure Vulnerability Audit
Port: 8080, 443, 22
Services: OpenSSH 8.9p1, Nginx 1.18.0
IP Range: 198.51.100.0/24
Status: Mitigated and closed.`,
    commentsCount: 47,
    views: 5700,
    author: 'z',
    authorRank: 'Council',
    addedDate: 'Sep 12, 2026',
    createdAt: '2026-09-12T12:00:00Z',
    isPinned: true,
    pinColor: 'blue',
    mimeType: 'text/plain',
  },
  {
    id: 'john_berlinhoa',
    title: 'John BerlinHOA',
    content: `Full Name: John Berlin HOA Record
Location: Berlin, Germany
Email: info@berlin-hoa-internal.org
Registration Date: 2024-03-11
Reference ID: BER-2026-99120
Public record extract.`,
    commentsCount: 10,
    views: 2300,
    author: 'Anonymous',
    addedDate: 'Sep 24, 2026',
    createdAt: '2026-09-24T14:30:00Z',
    isPinned: true,
    mimeType: 'text/plain',
  },
  {
    id: 'deepintel_tool',
    title: 'DeepIntel BEST DOXXING TOOL',
    content: `DeepIntel Recon & Intelligence Suite v4.2
Official Repository & Command Guide:
Telegram Channel: https://t.me/doxbin_official
Telegram Chat: https://t.me/doxbin_chat

Features:
- Fast username permutation scanner
- Breach compilation cross-referencing
- Discord snowflake ID resolver
- Reverse telephone lookup engine

Usage:
$ python3 deepintel.py --query <target_handle> --threads 20`,
    commentsCount: 0,
    views: 112600,
    author: 'support',
    authorRank: 'Manager',
    addedDate: 'Apr 17, 2026',
    createdAt: '2026-04-17T10:00:00Z',
    isPinned: true,
    pinColor: 'purple',
    mimeType: 'text/plain',
  },
  {
    id: 'misery',
    title: 'misery',
    content: `PROJECT: MISERY
Version: 1.0.8
Author: twink [Rich]

Config payload:
{
  "target": "global_relay",
  "proxy_mode": "tor_socks5",
  "port": 9050,
  "encrypted": true
}`,
    commentsCount: 4,
    views: 2300,
    author: 'twink',
    authorRank: 'Rich',
    addedDate: 'Sep 25, 2026',
    createdAt: '2026-09-25T16:20:00Z',
    isPinned: true,
    pinColor: 'gold',
    mimeType: 'text/plain',
  },
  {
    id: 'wdnc_telegram_chat',
    title: 'WDNC TELEGRAM CHAT',
    content: `OFFICIAL TELEGRAM COMMUNITY
Channel: https://t.me/wdnc_official
Chat: https://t.me/wdnc_chat

Rules:
1. No spamming or flooding
2. Use paste links for large dumps
3. Respect server staff & managers
4. Report fake impersonator channels to @jacked`,
    commentsCount: 1,
    views: 44700,
    author: 'jacked',
    authorRank: 'Admin',
    addedDate: 'Aug 2, 2026',
    createdAt: '2026-08-02T18:00:00Z',
    isPinned: true,
    pinColor: 'red',
    mimeType: 'text/plain',
  },

  // Regular Pastes (Image 1 & 4)
  {
    id: 'bwllx',
    title: 'bwllx',
    content: `Nome: Yngred Denise Rodrigues Cruz
CPF: 630.913.883-95
Número de telefone: +55 99 98176-1153
Tik Tok: @hurtiness @clfear
Instagram: @ogninica @oinwnc
Discord: @bwllx ID: 1544989767001837588
Endereço:
Rua Quinto, 1501
Cidade: Vera
Estado: Mato Grosso
Endereço próximo: R. Quito, Vera - MT, 78880-000`,
    commentsCount: 0,
    views: 3,
    author: 'zfyy',
    addedDate: 'Sep 26, 2026',
    createdAt: '2026-09-26T09:12:00Z',
    mimeType: 'text/plain (text/plain)',
  },
  {
    id: 'sluha',
    title: 'Sluha',
    content: `User Dossier: Sluha
Handle: fiwer_sluha
Service: Telegram & Discord
Known aliases: sluh4, fiwer1337
Activity: Regular text dumps`,
    commentsCount: 0,
    views: 3,
    author: 'Fiwer1337',
    addedDate: 'Sep 26, 2026',
    createdAt: '2026-09-26T09:05:00Z',
    mimeType: 'text/plain',
  },
  {
    id: 'botnet_c2_endpoints',
    title: 'Mirai C2 Host List & Payload Scripts',
    content: `#!/usr/bin/env bash
# Mirai CNC Scanner configuration
export CNC_HOST="185.220.101.44"
export CNC_PORT="2323"
echo "[+] Initializing scanner on subnet..."`,
    commentsCount: 18,
    views: 1240,
    author: 'hell',
    authorRank: 'Mod',
    addedDate: 'Sep 25, 2026',
    createdAt: '2026-09-25T11:00:00Z',
    mimeType: 'text/x-shellscript',
  },
  {
    id: 'telegram_api_scrapers',
    title: 'Telegram Fast Member Scraper Python Tool',
    content: `import asyncio
from telethon import TelegramClient

api_id = 2819201
api_hash = 'd41d8cd98f00b204e9800998ecf8427e'
client = TelegramClient('anon_session', api_id, api_hash)

async def main():
    async for dialog in client.iter_dialogs():
        print(dialog.name, dialog.id)`,
    commentsCount: 9,
    views: 890,
    author: 'nenavidet',
    authorRank: 'Council',
    addedDate: 'Sep 24, 2026',
    createdAt: '2026-09-24T18:00:00Z',
    mimeType: 'text/x-python',
  },
];

export const INITIAL_USERS: Record<string, UserProfile[]> = {
  Admin: [
    {
      id: 1042,
      username: 'jacked',
      rank: 'Admin',
      pastesCount: 1,
      commentsCount: 9,
      joinedDate: 'Jul 16, 2019',
    },
    {
      id: 278811,
      username: 'Inspector',
      rank: 'Admin',
      pastesCount: 0,
      commentsCount: 1,
      joinedDate: 'Sep 23, 2022',
    },
  ],
  Manager: [
    {
      id: 14,
      username: 'support',
      rank: 'Manager',
      pastesCount: 1,
      commentsCount: 115,
      joinedDate: 'Apr 14, 2019',
    },
    {
      id: 7819,
      username: 'ceo',
      rank: 'Manager',
      pastesCount: 0,
      commentsCount: 50,
      joinedDate: 'Jun 24, 2020',
    },
  ],
  Mod: [
    {
      id: 290795,
      username: 'hell',
      rank: 'Mod',
      pastesCount: 7,
      commentsCount: 258,
      joinedDate: 'Dec 26, 2022',
    },
    {
      id: 568298,
      username: 'Sitri',
      rank: 'Mod',
      pastesCount: 0,
      commentsCount: 93,
      joinedDate: 'Jul 10, 2025',
    },
  ],
  Council: [
    {
      id: 14638,
      username: 'nenavidet',
      rank: 'Council',
      pastesCount: 1,
      commentsCount: 38,
      joinedDate: 'Oct 5, 2020',
    },
    {
      id: 522065,
      username: 'cherrys',
      rank: 'Council',
      pastesCount: 0,
      commentsCount: 0,
      joinedDate: 'Dec 22, 2024',
    },
  ],
};
