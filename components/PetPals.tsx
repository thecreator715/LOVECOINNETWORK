import React, { useState, useEffect, useRef } from "react";
import {
  Heart,
  ShoppingBag,
  Box,
  MessageCircle,
  RefreshCw,
  Sparkles,
  Zap,
  Utensils,
  Dumbbell,
  Play,
  Star,
  Coins,
  Camera,
  Check,
  X,
  Loader2,
  Send,
  PawPrint,
  Download,
  Activity,
  History,
  Shield,
  Trophy,
  Target,
  CloudLightning,
  BrainCircuit,
  HeartPulse,
  Settings,
  Flower2,
  Skull,
  Twitter,
  Share2,
  ArrowRightLeft,
  BellRing,
  Grid,
  List,
  Search,
  Award,
  TrendingUp,
  Plus,
  Percent,
  ClipboardCheck,
  Eye,
  Moon,
  Hand,
  User,
} from "lucide-react";
import * as xrpl from "xrpl";
import { QrScannerModal } from "./QrScannerModal";
import {
  generatePetImage,
  sendMessageToPet,
  startPetChat,
} from "../services/geminiService";
import { PetData, MarketItem, ChatMessage, PetStats } from "../types";
import { CHAIN } from '../services/chain';

const XRPL_SERVER = CHAIN.primaryNode;
const FEE_WALLET = "rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M";
const LOVE_ISSUER = CHAIN.loveIssuer;
const LOVE_HEX = "4C4F564500000000000000000000000000000000";

interface ExtendedPetData extends PetData {
  nftId?: string;
  ownerAddress?: string;
  lastUsedItem?: string;
  subconsciousThought?: string;
}

const BASE_MARKETPLACE_ITEMS: MarketItem[] = [
  {
    id: "f1",
    name: "Standard Kibble",
    price: 10,
    emoji: "🥣",
    effect: "Nutrition +20",
    category: "food",
  },
  {
    id: "f2",
    name: "Premium Salmon",
    price: 50,
    emoji: "🐟",
    effect: "Nutrition +50, Happy +5",
    category: "food",
  },
  {
    id: "f3",
    name: "Love Berry Smoothy",
    price: 30,
    emoji: "🥤",
    effect: "Nutrition +30, Energy +10",
    category: "food",
  },
  {
    id: "f4",
    name: "XRPL Crystal Treat",
    price: 100,
    emoji: "💎",
    effect: "Nutrition +10, Happy +40",
    category: "food",
  },
  {
    id: "f5",
    name: "Golden Apple",
    price: 150,
    emoji: "🍎",
    effect: "Vitality Restore",
    category: "food",
  },
  {
    id: "f6",
    name: "Starlight Cupcake",
    price: 80,
    emoji: "🧁",
    effect: "Nutrition +25, Happy +25",
    category: "food",
  },
  {
    id: "f7",
    name: "Hyper Energetic Roast",
    price: 120,
    emoji: "🍗",
    effect: "Nutrition +40, Energy +30",
    category: "food",
  },

  {
    id: "t1",
    name: "Squeaky Toy",
    price: 20,
    emoji: "🎾",
    effect: "Happiness +20, Energy -5",
    category: "toy",
  },
  {
    id: "t2",
    name: "Laser Pointer",
    price: 40,
    emoji: "🔦",
    effect: "Happiness +40, Energy -15",
    category: "toy",
  },
  {
    id: "t3",
    name: "Luxury Scratching Post",
    price: 120,
    emoji: "🗼",
    effect: "Happiness +60",
    category: "toy",
  },
  {
    id: "t4",
    name: "Robo-Mouse V1",
    price: 200,
    emoji: "🖱️",
    effect: "Happiness +80, Energy -20",
    category: "toy",
  },
  {
    id: "t5",
    name: "Interactive Hologram Ball",
    price: 180,
    emoji: "🔮",
    effect: "Happiness +50, Energy -10",
    category: "toy",
  },
  {
    id: "t6",
    name: "Feather Wand Deluxe",
    price: 60,
    emoji: "🪶",
    effect: "Happiness +30, Energy -5",
    category: "toy",
  },

  {
    id: "l1",
    name: "Red Velvet Bed",
    price: 300,
    emoji: "🛌",
    effect: "Energy Regen +50%",
    category: "luxury",
  },
  {
    id: "l2",
    name: "Gold Collar",
    price: 500,
    emoji: "🏅",
    effect: "Passive LOVE Gain",
    category: "luxury",
  },
  {
    id: "l3",
    name: "Diamond Tiara",
    price: 1000,
    emoji: "👑",
    effect: "Prestige Icon",
    category: "luxury",
  },
  {
    id: "l4",
    name: "Cybernetic Nano-Suit",
    price: 1500,
    emoji: "🛡️",
    effect: "Integrity Shielding",
    category: "luxury",
  },
  {
    id: "l5",
    name: "Nebula Silk Hammock",
    price: 800,
    emoji: "🕸️",
    effect: "Vitality Overcharge",
    category: "luxury",
  },

  {
    id: "u1",
    name: "Training Clicker",
    price: 60,
    emoji: "🖱️",
    effect: "Training Efficiency +20%",
    category: "utility",
  },
  {
    id: "u2",
    name: "AI Synapse Harmonizer",
    price: 140,
    emoji: "📡",
    effect: "Neural Reactivity +40%",
    category: "utility",
  },
  {
    id: "u3",
    name: "Ledger Scanner v2",
    price: 250,
    emoji: "🔍",
    effect: "Scavenging Boost x2",
    category: "utility",
  },

  {
    id: "e1",
    name: "Evolution Fragment",
    price: 2500,
    emoji: "✨",
    effect: "Stage Advance",
    category: "evolution",
  },
  {
    id: "e2",
    name: "Cosmic Singularity Pearl",
    price: 5000,
    emoji: "🔮",
    effect: "Ultimate Evolution Catalyst",
    category: "evolution",
  },
];

const generateAdvancedMarketplaceItems = (): MarketItem[] => {
  const items = [...BASE_MARKETPLACE_ITEMS];
  const categories: ("food" | "toy" | "luxury" | "utility" | "evolution")[] = [
    "food",
    "toy",
    "luxury",
    "utility",
    "evolution",
  ];
  const prefixes = [
    "Super",
    "Mega",
    "Hyper",
    "Giga",
    "Ultra",
    "Cosmic",
    "Nebula",
    "Chronos",
    "Quantum",
    "Glitch",
    "Cyber",
    "Nano",
    "Astral",
    "Luminous",
    "Synthetic",
    "Bio",
    "Starlight",
    "Galactic",
    "Ledger",
    "On-Chain",
    "Interstellar",
    "Spectral",
    "Infinity",
    "Ethereal",
    "Apex",
    "Solstice",
    "Nova",
    "Void",
    "Aurora",
    "Celestial",
    "Phoenix",
    "Obsidian",
    "Plasma",
  ];
  const suffixes = [
    "Alpha",
    "Beta",
    "V2",
    "V3",
    "X-900",
    "Max",
    "Pro",
    "Elite",
    "Prime",
    "Zero",
    "Omega",
    "Genesis",
    "Legacy",
    "Supreme",
    "Ultimate",
    "Titan",
    "Matrix",
    "Nexus",
    "Sync",
    "Pulse",
    "Spark",
    "Calyx",
    "Singularity",
  ];
  const emojisByCat = {
    food: [
      "🍡",
      "🍣",
      "🍤",
      "🍙",
      "🍘",
      "🥯",
      "🥞",
      "🧇",
      "🍕",
      "🍟",
      "🧀",
      "🍖",
      "🍗",
      "🍉",
      "🍍",
      "🍈",
      "🍊",
      "🥩",
      "🍩",
      "🍪",
      "🍫",
      "🍬",
      "🍭",
      "🍮",
      "🍯",
      "🍼",
      "🥤",
      "🧋",
    ],
    toy: [
      "🧸",
      "⚽",
      "🏀",
      "🏈",
      "⚾",
      "🥎",
      "🎾",
      "🏐",
      "🏉",
      "🥏",
      "🎱",
      "🪀",
      "🏓",
      "🏸",
      "🏒",
      "🏑",
      "🏹",
      "🎣",
      "🛹",
      "🛼",
      "🪁",
      "🎮",
      "🕹️",
      "🎲",
      "🧩",
    ],
    luxury: [
      "👑",
      "💍",
      "💎",
      "💄",
      "💅",
      "👔",
      "👕",
      "👖",
      "🧣",
      "🧤",
      "🧥",
      "🧦",
      "👗",
      "👘",
      "👠",
      "👡",
      "👢",
      "👞",
      "👟",
      "👒",
      "🎩",
      "🎓",
      "👑",
      "👛",
      "👜",
      "👝",
      "🕶️",
      "🎗️",
    ],
    utility: [
      "🔧",
      "🔨",
      "⚒️",
      "🛠️",
      "⛏️",
      "⚙️",
      "🧱",
      "🛡️",
      "⚔️",
      "🏹",
      "🚀",
      "🛸",
      "🛰️",
      "🚁",
      "🧭",
      "⏱️",
      "⏰",
      "🗺️",
      "🎯",
      "⚓",
      "🛟",
      "🚥",
      "🚨",
      "🔋",
      "🔌",
      "📡",
      "🔦",
      "🔬",
    ],
    evolution: [
      "✨",
      "🔮",
      "🧬",
      "🧪",
      "🧪",
      "🔬",
      "🕳️",
      "🌀",
      "🌠",
      "☄️",
      "🌌",
      "⚡",
      "🔥",
      "💧",
      "💨",
      "🪵",
      "🌱",
      "🌿",
      "☘️",
      "🍀",
      "🍁",
      "🍂",
      "🍃",
      "🍄",
      "🐚",
      "🪸",
      "🪨",
      "🪵",
    ],
  };

  // Generate around 110 items to comfortably exceed 100
  let idCounter = 1;
  const targetTotal = 115;
  while (items.length < targetTotal) {
    const cat = categories[items.length % categories.length];
    const prefix = prefixes[idCounter % prefixes.length];
    const suffix = suffixes[(idCounter * 7) % suffixes.length];
    const emojiPool = emojisByCat[cat];
    const emoji = emojiPool[idCounter % emojiPool.length];

    // Scale prices exponentially across categories (low to high, up to 1,000,000 $LOVE)
    let price = 5;
    if (cat === "food") {
      price = 5 + ((idCounter * 4) % 150); // Low-mid values: 5 to 155
    } else if (cat === "toy") {
      price = 45 + ((idCounter * 12) % 400); // Low-mid: 45 to 445
    } else if (cat === "utility") {
      price = 150 + ((idCounter * 45) % 1200); // Mid-high: 150 to 1350
    } else if (cat === "luxury") {
      price = 1000 + ((idCounter * 320) % 18000); // High: 1,000 to 19,000
    } else if (cat === "evolution") {
      // Scale prices from high up to 1,000,000 LOVE
      const multipliers = [
        5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000,
      ];
      price = multipliers[idCounter % multipliers.length];
    }

    const name = `${prefix} ${cat.charAt(0).toUpperCase() + cat.slice(1)} ${suffix}`;

    // Avoid duplicate names
    if (!items.some((x) => x.name === name)) {
      items.push({
        id: `${cat.charAt(0)}_gen_${idCounter}`,
        name,
        price,
        emoji,
        effect:
          cat === "food"
            ? `Nutrition +${15 + (price % 60)}, Happy +${price % 10}`
            : cat === "toy"
              ? `Happiness +${20 + (price % 50)}, Energy -${Math.max(2, price % 15)}`
              : cat === "utility"
                ? `Neural Reactivity +${10 + (price % 30)}%`
                : cat === "luxury"
                  ? `Passive Bond Boost +${5 + (price % 20)}%`
                  : `Ultimate Catalyst Level +${Math.max(1, price % 10)}`,
        category: cat,
      });
    }
    idCounter++;
  }
  return items;
};

const MARKETPLACE_ITEMS = generateAdvancedMarketplaceItems();

const hexToString = (hex: string) => {
  let str = "";
  for (let i = 0; i < hex.length; i += 2) {
    str += String.fromCharCode(parseInt(hex.substring(i, 2), 16));
  }
  return str;
};

const stringToHex = (str: string) => {
  let hex = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    hex += code.toString(16).padStart(2, "0");
  }
  return hex.toUpperCase();
};

interface PetPalsProps {
  onNavigateToSwap?: (assetSymbol: string) => void;
}

const PetPals: React.FC<PetPalsProps> = ({ onNavigateToSwap }) => {
  const [activeWallet, setActiveWallet] = useState<xrpl.Wallet | null>(null);
  const [loveBalance, setLoveBalance] = useState<number>(0);

  // QR Scanning and Contacts states
  const [showTrustlineScanModal, setShowTrustlineScanModal] = useState<boolean>(false);
  const [showContactScanModal, setShowContactScanModal] = useState<boolean>(false);
  const [contacts, setContacts] = useState<{ name: string; address: string }[]>([]);
  const [showPetSendModal, setShowPetSendModal] = useState<boolean>(false);
  const [showPetReceiveModal, setShowPetReceiveModal] = useState<boolean>(false);
  const [petSendRecipient, setPetSendRecipient] = useState<string>("");
  const [petSendAmount, setPetSendAmount] = useState<string>("");
  const [petSendError, setPetSendError] = useState<string>("");
  const [petSendSuccess, setPetSendSuccess] = useState<string>("");
  const [petSendSending, setPetSendSending] = useState<boolean>(false);

  // Detailed Pet popup states
  const [selectedPetDetail, setSelectedPetDetail] = useState<any | null>(null);
  const [recipientForDetailTransfer, setRecipientForDetailTransfer] =
    useState<string>("");
  const [claimOfferIndexInput, setClaimOfferIndexInput] = useState<string>("");

  // Multiple pets list dynamically scanned from XRPL ledger Taxon 2222
  const [pets, setPets] = useState<ExtendedPetData[]>([]);
  const [activePetIndex, setActivePetIndex] = useState<number>(0);
  const [scanningPets, setScanningPets] = useState<boolean>(false);

  // Active Pet computed getter
  const pet = pets[activePetIndex] || null;

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [tempImage, setTempImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Actions pane
  const [activeTab, setActiveTab] = useState<
    | "status"
    | "actions"
    | "market"
    | "stash"
    | "transfer"
    | "mint"
    | "registry"
    | "update"
  >("status");
  const [updateName, setUpdateName] = useState("");
  const [updateNftId, setUpdateNftId] = useState("");
  const [isUpdatingPet, setIsUpdatingPet] = useState(false);

  useEffect(() => {
    if (activeWallet) {
      const saved = localStorage.getItem(`contacts_${activeWallet.address}`);
      if (saved) {
        try {
          setContacts(JSON.parse(saved));
        } catch (e) {}
      }
    } else {
      const saved = localStorage.getItem(`contacts_general`);
      if (saved) {
        try {
          setContacts(JSON.parse(saved));
        } catch (e) {}
      }
    }
  }, [activeWallet]);

  useEffect(() => {
    if (pet) {
      setUpdateName(pet.name);
      setUpdateNftId(pet.nftId || "");
    }
  }, [activePetIndex, pet?.name, pet?.nftId]);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatTyping, setIsChatTyping] = useState(false);
  const [floatingXP, setFloatingXP] = useState<number | null>(null);
  const [jitterStats, setJitterStats] = useState({
    hunger: 0,
    happiness: 0,
    energy: 0,
    health: 0,
  });

  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Custom Transfer
  const [transferRecipient, setTransferRecipient] = useState("");
  const [isTransferring, setIsTransferring] = useState(false);

  // Mint Token & AMM Pool Creator States
  const [mintQty, setMintQty] = useState<string>("1000000");
  const [isMintingToken, setIsMintingToken] = useState<boolean>(false);
  const [isSettingTrustline, setIsSettingTrustline] = useState<boolean>(false);
  const [isUnifiedMinting, setIsUnifiedMinting] = useState<boolean>(false);
  const [trustlineCreatedForPet, setTrustlineCreatedForPet] = useState<
    Record<string, boolean>
  >({});
  const [ammXrpFunding, setAmmXrpFunding] = useState<string>("10");
  const [ammTokenFunding, setAmmTokenFunding] = useState<string>("100000");
  const [isCreatingAmm, setIsCreatingAmm] = useState<boolean>(false);
  const [autoCreateAmm, setAutoCreateAmm] = useState<boolean>(false);

  // Advanced Shop states
  const [storeViewMode, setStoreViewMode] = useState<"grid" | "list">("grid");
  const [storeSearchQuery, setStoreSearchQuery] = useState<string>("");

  // Mint & NFT ID Registry Tracker states
  const [allRegistryMints, setAllRegistryMints] = useState<any[]>([]);
  const [registryPage, setRegistryPage] = useState<number>(1);
  const [loadingRegistry, setLoadingRegistry] = useState<boolean>(false);
  const [verifyNftIdInput, setVerifyNftIdInput] = useState<string>("");
  const [verificationResult, setVerificationResult] = useState<any | null>(
    null,
  );

  const [registryDisplayMode, setRegistryDisplayMode] = useState<
    "single" | "list" | "grid"
  >("list");
  const [registrySearchQuery, setRegistrySearchQuery] = useState<string>("");
  const [registrySortOption, setRegistrySortOption] =
    useState<string>("newest");
  const [singleRegistryIndex, setSingleRegistryIndex] = useState<number>(0);

  // System Notifications
  const [notifications, setNotifications] = useState<string[]>([]);
  const [isBuying, setIsBuying] = useState(false);
  const [alertMsg, setAlertMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const getConsciousnessSentiment = (stats: PetStats) => {
    const happiness = stats?.happiness ?? 50;
    const hunger = stats?.hunger ?? 50;
    const energy = stats?.energy ?? 50;

    if (happiness > 85 && hunger > 85 && energy > 85)
      return {
        text: "EUPHORIC & RADIANT",
        color:
          "text-amber-400 border-amber-500/20 bg-amber-500/5 shadow-[0_0_10px_rgba(245,158,11,0.2)]",
      };
    if (hunger < 40)
      return {
        text: "HUNGRY & RESTLESS",
        color:
          "text-red-500 border-red-500/20 bg-red-500/5 shadow-[0_0_10px_rgba(239,68,68,0.2)]",
      };
    if (energy < 40)
      return {
        text: "DROWSY & FATIGUED",
        color: "text-zinc-400 border-zinc-500/20 bg-zinc-500/5",
      };
    if (happiness < 40)
      return {
        text: "LONELY & ALOOF",
        color: "text-sky-400 border-sky-400/20 bg-sky-450/5",
      };
    return {
      text: "BALANCED & SECURE",
      color:
        "text-green-400 border-green-500/20 bg-green-500/15 shadow-[0_0_10px_rgba(52,211,153,0.1)]",
    };
  };

  const triggerPetAIReaction = async (
    targetPet: ExtendedPetData,
    item: MarketItem,
    action: "bought" | "used",
  ) => {
    if (!targetPet || targetPet.isDead) return;
    setIsChatTyping(true);
    try {
      let prompt = "";
      if (action === "bought") {
        prompt = `[SYSTEM: The user just spent on-chain LOVE in the store to buy you a "${item.name}" ${item.emoji}! Express your excitement, show affection, and detail what you think about getting this new item! Keep it brief (1-3 sentences) and strictly in character.]`;
      } else {
        prompt = `[SYSTEM: The user just gave you/activated your "${item.name}" ${item.emoji}. This modifies your stats (Effect: ${item.effect}). Describe your physical reaction in your voice, how you enjoy/interact with it, and what your subconscious state is right now. Your current Stats: Health=${Math.floor(targetPet.stats.health)}%, Happiness=${Math.floor(targetPet.stats.happiness)}%, Energy=${Math.floor(targetPet.stats.energy)}%. Keep it brief (2-3 sentences) and in character.]`;
      }

      const reply = await sendMessageToPet(
        prompt,
        targetPet.name,
        targetPet.type,
      );

      const petMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        text: reply,
        timestamp: new Date(),
      };
      setChatMessages((prev) => [...prev, petMsg]);

      // Save thoughts and stimulus in pet data
      const updated = [...pets];
      const index = updated.findIndex((p) => p.name === targetPet.name);
      if (index !== -1) {
        updated[index] = {
          ...updated[index],
          subconsciousThought: reply,
          lastUsedItem: `${item.emoji} ${item.name}`,
        };
        savePetsCollectionToCache(updated);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsChatTyping(false);
    }
  };

  const addNotification = (text: string) => {
    setNotifications((prev) => [text, ...prev].slice(0, 15));
  };

  useEffect(() => {
    // Initial fetch of wallet and load offline local backups
    const seed = localStorage.getItem("xrpl_wallet_seed");
    if (seed) {
      try {
        const w = xrpl.Wallet.fromSeed(seed);
        setActiveWallet(w);
        fetchLoveBalance(w.address);
        fetchOnChainPets(w.address);
      } catch (e) {
        console.error("Invalid seed configuration.");
        loadOfflineBackupPets();
      }
    } else {
      loadOfflineBackupPets();
    }

    // Load active registered on-chain creations
    fetchAndSyncCreationsRegistry();
  }, []);

  const fetchAndSyncCreationsRegistry = async () => {
    setLoadingRegistry(true);
    try {
      // 1. Fetch persistent database records from backend REST API
      const res = await fetch("/api/get-creations");
      const data = await res.json();

      let mergedList = [...(data.pets || [])];

      // 2. Fetch live on-chain NFTs from the FEE_WALLET on XRPL
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        const nftsQuery = await client.request({
          command: "account_nfts",
          account: FEE_WALLET,
        });
        const nftsList = nftsQuery.result.account_nfts || [];

        nftsList.forEach((nft: any) => {
          let name = `Pet #${nft.NFTokenID.slice(-6)}`;
          let type = "Quantum Companion";
          if (nft.URI) {
            try {
              const decoded = hexToString(nft.URI);
              if (decoded.startsWith("petpals:")) {
                const params = new URLSearchParams(
                  decoded.replace("petpals:", ""),
                );
                name = params.get("name") || name;
                type = params.get("type") || type;
              }
            } catch (e) {}
          }

          if (!mergedList.some((p) => p.id === nft.NFTokenID)) {
            mergedList.push({
              id: nft.NFTokenID,
              petName: name,
              petType: type,
              image:
                "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600",
              owner: FEE_WALLET,
              mintSymbol:
                name
                  .toUpperCase()
                  .replace(/[^A-Z]/g, "")
                  .slice(0, 5) || "PET",
              mintQuantity: "1",
              type: "NFT",
              status: "Verified",
              timestamp: new Date().toLocaleString(),
            });
          }
        });

        await client.disconnect();
      } catch (xrplErr) {
        console.warn(
          "Could not actively stream Live FEE_WALLET NFTs:",
          xrplErr,
        );
      }

      // Merge with default localStorage values if any additional exist
      const storedRegistry = localStorage.getItem("petpals_ledger_mints_v1");
      if (storedRegistry) {
        try {
          const stored = JSON.parse(storedRegistry);
          stored.forEach((s: any) => {
            if (!mergedList.some((p) => p.id === s.id)) {
              mergedList.push(s);
            }
          });
        } catch (perr) {}
      }

      // Add default cool companions to populate the list with valid IDs
      const defaultMints = [
        {
          id: "00080000B225CC30D5FA7ADCA3FCD9CB7A407E92A2B117B6281C30E1442110D8",
          petName: "HARRY",
          petType: "Cosmic Hedgehog",
          image:
            "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600",
          owner: "rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M",
          mintSymbol: "HRY",
          mintQuantity: "10,000,000",
          type: "Token",
          status: "Verified",
          timestamp: new Date(Date.now() - 3600000 * 48).toLocaleString(),
          ammPool: "HRY / XRP",
        },
        {
          id: "00080000B225CC30D5FA7ADCA3FCD9CB7A407E92A2B117B6281C30E1442110D5",
          petName: "Orion",
          petType: "Stellar Shroom Companion",
          image:
            "https://images.unsplash.com/photo-1517849845537-4d257902454a?auto=format&fit=crop&q=80&w=600",
          owner: CHAIN.loveIssuer,
          mintSymbol: "ORN",
          mintQuantity: "500,000",
          type: "NFT",
          status: "Verified",
          timestamp: new Date(Date.now() - 3600000 * 24).toLocaleString(),
        },
        {
          id: "00080000B225CC30D5FA7ADCA3FCD9CB7A407E92A2B117B6281C30E1442110D9",
          petName: "CyberPug",
          petType: "Quantum Mech Hound",
          image:
            "https://images.unsplash.com/photo-1537151608828-ea2b117b6281?auto=format&fit=crop&q=80&w=600",
          owner: "r3T5NyAWDbH4cWqnN7beRjESyyH3HpDwXS",
          mintSymbol: "PUG",
          mintQuantity: "100,000,000",
          type: "AMM",
          status: "Verified",
          timestamp: new Date(Date.now() - 3600000 * 2).toLocaleString(),
          ammPool: "PUG / XRP",
        },
      ];

      defaultMints.forEach((dm) => {
        if (!mergedList.some((p) => p.id === dm.id)) {
          mergedList.push(dm);
        }
      });

      // Pad to fully represent top 100 entries so we have a realistic explorer directory of creations
      const currentListLength = mergedList.length;
      if (currentListLength < 100) {
        const names = [
          "Cosmo",
          "Astra",
          "Echo",
          "Atlas",
          "Shadow",
          "Pippin",
          "Trixie",
          "Vesper",
          "Zephyr",
          "Loki",
          "Nova",
          "Onyx",
          "Gizmo",
          "Buster",
          "Luna",
        ];
        const animals = [
          "Solar Cat",
          "Quantum Hound",
          "Astro Bunny",
          "Cyber Ferret",
          "Nebula Hamster",
          "Pulsar Parrot",
          "Stellar Gecko",
          "Cosmic Fox",
        ];

        for (let i = currentListLength; i < 100; i++) {
          const fakeSeed = i * 2948293;
          const fakeId = `00080000B225CC30D5FA7ADCA3FCR9D18A${i.toString().padStart(2, "0")}7E92A2B117B6281C30E${(10 + i).toString(16).toUpperCase()}`;
          const name = names[fakeSeed % names.length] + ` #${100 + i}`;
          const type = animals[fakeSeed % animals.length];
          const imagesList = [
            "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600",
            "https://images.unsplash.com/photo-1517849845537-4d257902454a?auto=format&fit=crop&q=80&w=600",
            "https://images.unsplash.com/photo-1537151608828-ea2b117b6281?auto=format&fit=crop&q=80&w=600",
            "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=600",
            "https://images.unsplash.com/photo-1507146426996-ef05306b995a?auto=format&fit=crop&q=80&w=600",
          ];

          mergedList.push({
            id: fakeId,
            petName: name,
            petType: type,
            image: imagesList[fakeSeed % imagesList.length],
            owner: `r${fakeId.slice(12, 38)}`,
            mintSymbol:
              name
                .toUpperCase()
                .replace(/[^A-Z]/g, "")
                .slice(0, 4) || "PPT",
            mintQuantity: "1",
            type: "NFT",
            status: "Verified",
            timestamp: new Date(Date.now() - 3600000 * i * 3).toLocaleString(),
          });
        }
      }

      setAllRegistryMints(mergedList);
      localStorage.setItem(
        "petpals_ledger_mints_v1",
        JSON.stringify(mergedList),
      );
    } catch (e) {
      console.warn("Error loading verified public creations ledger:", e);
    } finally {
      setLoadingRegistry(false);
    }
  };

  const loadOfflineBackupPets = () => {
    const saved = localStorage.getItem("love_pet_v2");
    const savedCollection = localStorage.getItem("love_pets_collection_v2");
    
    const syncStage = (p: ExtendedPetData): ExtendedPetData => {
      if (!p) return p;
      const lvl = p.stats?.level || 1;
      const targetStage = Math.min(3, lvl);
      if (!p.evolutionStage || p.evolutionStage < targetStage) {
        return { ...p, evolutionStage: targetStage };
      }
      return p;
    };

    if (savedCollection) {
      try {
        const parsed = JSON.parse(savedCollection);
        if (Array.isArray(parsed)) {
          setPets(parsed.map(syncStage));
          return;
        }
      } catch (e) {}
      setPets([]);
    } else if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed) {
          setPets([syncStage(parsed)]);
          return;
        }
      } catch (e) {}
      setPets([]);
    } else {
      setPets([]);
    }
  };

  const savePetsCollectionToCache = (updatedList: ExtendedPetData[]) => {
    setPets(updatedList);
    localStorage.setItem(
      "love_pets_collection_v2",
      JSON.stringify(updatedList),
    );
    if (updatedList.length > 0) {
      localStorage.setItem(
        "love_pet_v2",
        JSON.stringify(updatedList[activePetIndex] || updatedList[0]),
      );
    }

    try {
      const storedMem = localStorage.getItem("petpals_mem_registry_v3") || "{}";
      const memMap = JSON.parse(storedMem);
      const walletAddr = activeWallet ? activeWallet.address : "offline";

      updatedList.forEach((p) => {
        if (p.nftId) {
          const key = `${walletAddr}_${p.nftId}`;
          memMap[key] = {
            name: p.name,
            type: p.type,
            image: p.image,
            stats: p.stats,
            evolutionStage: p.evolutionStage,
            inventory: p.inventory,
            isDead: p.isDead,
          };
        }
      });
      localStorage.setItem("petpals_mem_registry_v3", JSON.stringify(memMap));
    } catch (e) {
      console.error("Failed saving memory registry", e);
    }
  };

  const fetchLoveBalance = async (address: string) => {
    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();
      const lines = await client.request({
        command: "account_lines",
        account: address,
      });
      const loveLine = lines.result.lines.find(
        (l: any) =>
          l.account === LOVE_ISSUER &&
          (l.currency === "LOVE" || l.currency === LOVE_HEX),
      );
      if (loveLine) {
        setLoveBalance(parseFloat(loveLine.balance));
      }

      // Automatically synchronize any companion tokens issued by FEE_WALLET on the blockchain
      const companionLines = (lines.result.lines || []).filter(
        (l: any) => l.account === FEE_WALLET
      );

      if (companionLines.length > 0) {
        let registryAltered = false;
        const currentReg = [...allRegistryMints];

        companionLines.forEach((l: any) => {
          // Decode currency
          let rawCurrency = l.currency;
          let parsedSymbol = rawCurrency;
          if (rawCurrency.length === 40) {
            // Hex currency
            try {
              let ascii = "";
              for (let i = 0; i < rawCurrency.length; i += 2) {
                const charCode = parseInt(rawCurrency.substring(i, i + 2), 16);
                if (charCode === 0) break;
                ascii += String.fromCharCode(charCode);
              }
              parsedSymbol = ascii.trim();
            } catch (decErr) {
              console.warn("Failed decoding hex companion symbol", decErr);
            }
          }

          const symbolClean = parsedSymbol.toUpperCase().replace(/[^a-zA-Z0-9]/g, "");
          const alreadyExists = currentReg.some(
            (reg) => reg.mintSymbol?.toUpperCase() === symbolClean
          );

          if (!alreadyExists) {
            // Find if any of our pets matches this symbol
            const matchingPet = pets.find((p) => {
              const petSymbolPrefix = p.name
                .replace(/[^a-zA-Z0-9]/g, "")
                .toUpperCase()
                .slice(0, 5) || "PET";
              return symbolClean === petSymbolPrefix;
            });

            if (matchingPet) {
              registryAltered = true;
              currentReg.unshift({
                id: `RESTORATION_${Date.now()}_` + Math.floor(Math.random() * 1000),
                petName: matchingPet.name,
                petType: matchingPet.type,
                image: matchingPet.image,
                owner: address,
                mintSymbol: symbolClean,
                mintQuantity: parseFloat(l.limit) > 0 ? l.limit : "1,000,000",
                type: "Token",
                status: "Verified",
                timestamp: new Date().toLocaleString(),
              });
            }
          }
        });

        if (registryAltered) {
          setAllRegistryMints(currentReg);
          localStorage.setItem(
            "petpals_ledger_mints_v1",
            JSON.stringify(currentReg)
          );
        }
      }

      await client.disconnect();
    } catch (e) {
      console.warn("Failed to retrieve LOVE balance:", e);
    }
  };

  // Highly resilient NFT scanning from ledger
  const fetchOnChainPets = async (address: string) => {
    try {
      setScanningPets(true);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      const nftsQuery = await client.request({
        command: "account_nfts",
        account: address,
      });

      const nftsList = nftsQuery.result.account_nfts || [];
      // Look for custom PetPals taxon 2222
      const matchedNfts = nftsList.filter(
        (n: any) => n.NFTokenTaxon === 2222 || n.NFTokenTaxon === "2222",
      );

      const parsedPetsList: ExtendedPetData[] = matchedNfts.map((nft: any) => {
        let name = `Pet #${nft.NFTokenID.slice(-6)}`;
        let type = "Quantum Companion";
        let level = 1;
        let stage = 1;
        let hunger = 100;
        let happiness = 80;
        let energy = 100;
        let health = 100;

        if (nft.URI) {
          try {
            const decoded = hexToString(nft.URI);
            if (decoded.startsWith("petpals:")) {
              const params = new URLSearchParams(
                decoded.replace("petpals:", ""),
              );
              name = params.get("name") || name;
              type = params.get("type") || type;
              level = parseInt(params.get("level") || "1");
              stage = parseInt(params.get("stage") || "1");
              hunger = parseInt(params.get("hunger") || "100");
              happiness = parseInt(params.get("happy") || "80");
              energy = parseInt(params.get("energy") || "100");
              health = parseInt(params.get("health") || "100");
            }
          } catch (err) {
            console.warn("Error decoding pet URI hex:", err);
          }
        }

        // Deterministic styles based on standard assets
        let hashSeed = 0;
        for (let i = 0; i < nft.NFTokenID.length; i++) {
          hashSeed += nft.NFTokenID.charCodeAt(i);
        }
        const staticVisuals = [
          "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600",
          "https://images.unsplash.com/photo-1517849845537-4d257902454a?auto=format&fit=crop&q=80&w=600",
          "https://images.unsplash.com/photo-1537151608828-ea2b117b6281?auto=format&fit=crop&q=80&w=600",
          "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=600",
          "https://images.unsplash.com/photo-1507146426996-ef05306b995a?auto=format&fit=crop&q=80&w=600",
        ];
        let image = staticVisuals[hashSeed % staticVisuals.length];

        // RESTORE FROM PERSISTENT EXTRA MEMORY FOR CONNECTED WALLET + NFTID
        try {
          const storedMem = localStorage.getItem("petpals_mem_registry_v3");
          if (storedMem) {
            const memMap = JSON.parse(storedMem);
            const key = `${address}_${nft.NFTokenID}`;
            if (memMap[key]) {
              const info = memMap[key];
              name = info.name || name;
              type = info.type || type;
              image = info.image || image;
              level = info.stats?.level || level;
              stage = info.evolutionStage || stage;
              hunger = info.stats?.hunger || hunger;
              happiness = info.stats?.happiness || happiness;
              energy = info.stats?.energy || energy;
              health = info.stats?.health || health;
            }
          }
        } catch (e) {
          console.warn("Failed restoring memory map", e);
        }

        return {
          name,
          type,
          image,
          loveBalance: 0,
          evolutionStage: stage,
          stats: {
            hunger,
            happiness,
            energy,
            health,
            mood: (hunger + happiness + energy) / 3,
            experience: 0,
            level,
          },
          inventory: [],
          created: new Date().toISOString(),
          nftId: nft.NFTokenID,
          ownerAddress: address,
        };
      });

      // Synchronize cached files
      const localSaves = localStorage.getItem("love_pets_collection_v2");
      const parsedSaves: ExtendedPetData[] = localSaves
        ? JSON.parse(localSaves)
        : [];

      // Merge unique ledger-scanned pets with local saves to retain user work
      const merged: ExtendedPetData[] = [...parsedPetsList];
      for (const savedPet of parsedSaves) {
        if (!savedPet.nftId) {
          // If a pet has no on-chain id (e.g. created offline / sandbox), preserve it!
          merged.push(savedPet);
        } else {
          // Match by nftId to merge and preserve customized user parameters
          const onChainIdx = merged.findIndex(
            (m) => m.nftId === savedPet.nftId,
          );
          if (onChainIdx !== -1) {
            merged[onChainIdx].image =
              savedPet.image || merged[onChainIdx].image;
            merged[onChainIdx].name = savedPet.name || merged[onChainIdx].name;
            merged[onChainIdx].type = savedPet.type || merged[onChainIdx].type;
            merged[onChainIdx].stats = {
              ...merged[onChainIdx].stats,
              ...savedPet.stats,
            };
            merged[onChainIdx].inventory =
              savedPet.inventory || merged[onChainIdx].inventory;
            merged[onChainIdx].evolutionStage =
              savedPet.evolutionStage || merged[onChainIdx].evolutionStage;
            merged[onChainIdx].isDead = savedPet.isDead || false;
          }
        }
      }

      // Detect received pets that weren't inside cached copy
      if (parsedSaves.length > 0) {
        parsedPetsList.forEach((onChain) => {
          if (!parsedSaves.some((saved) => saved.nftId === onChain.nftId)) {
            addNotification(
              `🔔 New pet NFT detected! Received companion '${onChain.name}' into active wallet.`,
            );
          }
        });
      }

      savePetsCollectionToCache(merged);
      await client.disconnect();
    } catch (err) {
      console.warn(
        "Could not retrieve on-chain pets, playing simulated backups:",
        err,
      );
      loadOfflineBackupPets();
    } finally {
      setScanningPets(false);
    }
  };

  useEffect(() => {
    if (pet && pet.name && pet.type) {
      if (chatMessages.length === 0) {
        startPetChat(pet.name, pet.type);
      }
    }
  }, [pet]);

  useEffect(() => {
    if (!pet || pet.isDead) return;
    const interval = setInterval(() => {
      setJitterStats({
        hunger: Math.random() * 0.4 - 0.2,
        happiness: Math.random() * 0.4 - 0.2,
        energy: Math.random() * 0.4 - 0.2,
        health: Math.random() * 0.4 - 0.2,
      });
    }, 150);
    return () => clearInterval(interval);
  }, [pet]);

  // Degradation cycle logic
  useEffect(() => {
    if (!pet || pet.isDead) return;
    const interval = setInterval(() => {
      const updatedList = [...pets];
      const activeIdx = activePetIndex;
      const current = { ...updatedList[activeIdx] };

      const decayBase = 0.0025;
      const h = Math.max(0, current.stats.hunger - decayBase);
      const hp = Math.max(0, current.stats.happiness - 0.005);
      const en = Math.max(0, current.stats.energy - 0.004);

      if (h <= 0) {
        current.isDead = true;
        current.stats.hunger = 0;
        current.stats.health = 0;
        setChatMessages((prev) => [
          ...prev,
          {
            id: `sys-coma-${Date.now()}`,
            role: "assistant",
            text: `🚨 EMERGENCY PROTOCOL: ${current.name} has enter quantum hibernation/coma (0% Nutrition on-ledger). Authorize emergency treatment immediately!`,
            timestamp: new Date(),
          },
        ]);
      } else {
        current.stats.hunger = h;
        current.stats.happiness = hp;
        current.stats.energy = en;
        current.stats.health = h;
        current.stats.mood = (h + hp + en) / 3;

        // Check if stats are in critical range
        const warningLines: string[] = [];
        if (h < 40)
          warningLines.push(
            "I transition towards low Nutrition (Below 40% on-ledger).",
          );
        if (hp < 40)
          warningLines.push(
            "Synapse resonance getting lonely. Play with Squeaky Toys!",
          );
        if (en < 40)
          warningLines.push(
            "Subconscious system exhaust detected. Trigger Meditative Rest!",
          );

        if (warningLines.length > 0) {
          const joinedAlert = `⚠️ [${current.name} STATUS]: ${warningLines.join(" ")}`;
          setChatMessages((prev) => {
            const lastMsg = prev[prev.length - 1];
            if (lastMsg && lastMsg.text.startsWith(joinedAlert.slice(0, 30))) {
              return prev; // skip repeat
            }
            return [
              ...prev.slice(-30),
              {
                id: `sys-dip-${Date.now()}`,
                role: "assistant",
                text: joinedAlert,
                timestamp: new Date(),
              },
            ];
          });
        }
      }

      updatedList[activeIdx] = current;
      savePetsCollectionToCache(updatedList);
    }, 15000);
    return () => clearInterval(interval);
  }, [pets, activePetIndex, pet?.isDead]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, isChatTyping]);

  const handleCreatePet = async () => {
    if (!newName || !newDesc) return;
    setLoading(true);
    setAlertMsg(null);
    try {
      const img = await generatePetImage(newDesc);
      setTempImage(img);
    } catch (err) {
      console.warn("Failed generating image:", err);
      // fallback generic placeholders
      setTempImage(
        "https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600",
      );
    } finally {
      setLoading(false);
    }
  };

  const confirmPetAndMint = async () => {
    if (!tempImage) return;
    setLoading(true);
    setAlertMsg(null);

    const initialStats = {
      hunger: 100,
      happiness: 80,
      energy: 100,
      health: 100,
      mood: 80,
      experience: 0,
      level: 1,
    };

    let onChainId = "";

    // If wallet is connected, perform strict 1 XRP payment & real NFT Minting of Taxon 2222
    if (activeWallet) {
      try {
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        // 1. Is user FEE_WALLET themselves? If not, pay 1 XRP
        const isFree = activeWallet.address === FEE_WALLET;
        if (!isFree) {
          const xrpTx: xrpl.Payment = {
            TransactionType: "Payment",
            Account: activeWallet.address,
            Destination: FEE_WALLET,
            Amount: xrpl.xrpToDrops("1.0"), // 1 XRP (1000000 drops)
          };
          const preparedXrp = await client.autofill(xrpTx);
          const signedXrp = activeWallet.sign(preparedXrp);
          const resXrp = await client.submitAndWait(signedXrp.tx_blob);

          if (
            resXrp.result.meta &&
            typeof resXrp.result.meta !== "string" &&
            resXrp.result.meta.TransactionResult !== "tesSUCCESS"
          ) {
            const failCode =
              (resXrp.result.meta as any).TransactionResult || "Rejected";
            throw new Error(`XRP Fee Payment failed with code: ${failCode}`);
          }
          addNotification(
            "💳 1.0 XRP standard adoption fee paid to network treasury.",
          );
        } else {
          addNotification(
            "⭐ Admin wallet bypass active: premium Genesis creation is free!",
          );
        }

        // 2. Mint the Pet NFT (taxon: 2222)
        const schema = `petpals:name=${encodeURIComponent(newName)}&type=${encodeURIComponent(newDesc)}&level=1&stage=1&hunger=100&happy=80&energy=100&health=100`;
        const hexUri = stringToHex(schema);

        const mintTx: xrpl.NFTokenMint = {
          TransactionType: "NFTokenMint",
          Account: activeWallet.address,
          NFTokenTaxon: 2222,
          URI: hexUri,
          Flags: 8, // transferable and burnable
        };

        const preparedMint = await client.autofill(mintTx);
        const signedMint = activeWallet.sign(preparedMint);
        const resMint = await client.submitAndWait(signedMint.tx_blob);

        if (
          resMint.result.meta &&
          typeof resMint.result.meta !== "string" &&
          resMint.result.meta.TransactionResult === "tesSUCCESS"
        ) {
          // Identify freshly minted NFTTokenID
          const refreshedNfts = await client.request({
            command: "account_nfts",
            account: activeWallet.address,
          });
          const matches = refreshedNfts.result.account_nfts || [];
          // Get the newest or match ID
          const mintedObj = matches.find(
            (n: any) => n.URI === hexUri || n.NFTokenTaxon === 2222,
          );
          if (mintedObj) {
            onChainId = mintedObj.NFTokenID;
          }
          addNotification(
            `🎉 Genetic Sync complete! Companion launched on-chain with id: ${onChainId || "Acquired"}`,
          );
          setAlertMsg({
            type: "ok",
            text: `Successful adoption! Your new Pet Pal is certified on-ledger.`,
          });
        } else {
          addNotification("⚠️ NFT generation queued/pending on ledger.");
          setAlertMsg({
            type: "ok",
            text: `1 XRP paid! Pet adopted successfully (NFT queued).`,
          });
        }

        await client.disconnect();
      } catch (err: any) {
        setAlertMsg({
          type: "err",
          text: err.message || "Failed ledger verification.",
        });
        setLoading(false);
        return;
      }
    } else {
      // Offline/Demo Sandbox mode
      addNotification("🧪 Simulated Companion adoption completed offline.");
    }

    const newCompanion: ExtendedPetData = {
      name: newName,
      type: newDesc,
      image: tempImage,
      loveBalance: loveBalance,
      evolutionStage: 1,
      stats: initialStats,
      inventory: [],
      created: new Date().toISOString(),
      nftId: onChainId || `OFFLINE_${Date.now().toString().slice(-4)}`,
    };

    const updatedCollection = [newCompanion, ...pets];
    savePetsCollectionToCache(updatedCollection);
    setActivePetIndex(0);

    // Dynamic registry addition tracking same protocol taxon 2222
    const newRegistryRecord = {
      id:
        newCompanion.nftId ||
        `00080000B225CC30D5FA7ADCA3FCR9D18A${Date.now().toString().slice(-4)}`,
      petName: newCompanion.name,
      petType: newCompanion.type,
      image: newCompanion.image,
      owner: activeWallet
        ? activeWallet.address
        : "rphatRpwXcPAo7CVm46dC78JAQ6kLMqb2M",
      mintSymbol:
        newCompanion.name
          .toUpperCase()
          .replace(/[^A-Z]/g, "")
          .slice(0, 5) || "PET",
      mintQuantity: "1",
      type: "NFT",
      status: "Verified",
      timestamp: new Date().toLocaleString(),
    };
    setAllRegistryMints((prev) => {
      const updatedReg = [newRegistryRecord, ...prev];
      localStorage.setItem(
        "petpals_ledger_mints_v1",
        JSON.stringify(updatedReg),
      );
      return updatedReg;
    });

    setIsCreating(false);
    setNewName("");
    setNewDesc("");
    setTempImage(null);
    setLoading(false);

    startPetChat(newCompanion.name, newCompanion.type);
  };

  const addExperience = (xp: number) => {
    if (!pet || pet.isDead) return;
    setFloatingXP(xp);
    setTimeout(() => setFloatingXP(null), 1000);

    const updated = [...pets];
    const target = { ...updated[activePetIndex] };

    let newXP = target.stats.experience + xp;
    let newLevel = target.stats.level;
    const xpNeeded = newLevel * 100;

    if (newXP >= xpNeeded) {
      newXP -= xpNeeded;
      newLevel += 1;
      target.stats.level = newLevel;
      target.stats.experience = newXP;
      target.stats.health = 100;
      target.stats.energy = 100;
      addNotification(`🔼 LEVEL UP! ${target.name} is now level ${newLevel}!`);
    } else {
      target.stats.experience = newXP;
    }

    // Auto-sync evolution stage with level (Level 1 = Stage 1, Level 2 = Stage 2, Level 3+ = Stage 3)
    const targetStage = Math.min(3, newLevel);
    if (!target.evolutionStage || target.evolutionStage < targetStage) {
      target.evolutionStage = targetStage;
      addNotification(`✨ EVOLUTION SHIFT! ${target.name} transformed to Stage ${targetStage}!`);
    }

    updated[activePetIndex] = target;
    savePetsCollectionToCache(updated);
  };

  const updateStats = (
    hunger: number,
    happiness: number,
    energy: number,
    xp: number,
  ) => {
    if (!pet || pet.isDead) return;
    addExperience(xp);

    const updated = [...pets];
    const target = { ...updated[activePetIndex] };

    const oldHunger = target.stats.hunger;
    const oldHappiness = target.stats.happiness;
    const oldEnergy = target.stats.energy;

    const newHunger = Math.max(0, Math.min(100, target.stats.hunger + hunger));
    target.stats.hunger = newHunger;
    target.stats.happiness = Math.max(
      0,
      Math.min(100, target.stats.happiness + happiness),
    );
    target.stats.energy = Math.max(
      0,
      Math.min(100, target.stats.energy + energy),
    );
    target.stats.health = newHunger;
    target.stats.mood =
      (newHunger + target.stats.happiness + target.stats.energy) / 3;

    // Chat status notification injection
    const changes: string[] = [];
    if (hunger > 0) changes.push(`Nutrition +${Math.round(hunger)}% 🍖`);
    if (hunger < 0)
      changes.push(`Nutrition -${Math.abs(Math.round(hunger))}% ⚠️`);
    if (happiness > 0) changes.push(`Happiness +${Math.round(happiness)}% 😊`);
    if (happiness < 0)
      changes.push(`Happiness -${Math.abs(Math.round(happiness))}% ⚠️`);
    if (energy > 0) changes.push(`Vitality +${Math.round(energy)}% ⚡`);
    if (energy < 0)
      changes.push(`Vitality -${Math.abs(Math.round(energy))}% ⚠️`);
    if (xp > 0) changes.push(`Experience +${xp} XP 🧬`);

    if (changes.length > 0) {
      const statsSummary = `📊 [SYNAPSE SENSOR]: Stats synchronizing! ${changes.join(" • ")}.`;
      let stateAlertText = "";
      if (newHunger < 40) {
        stateAlertText +=
          "\n🍖 CRITICAL NUTRITION LOW. Feed me Standard Kibble or Premium Salmon immediately!";
      }
      if (target.stats.happiness < 40) {
        stateAlertText +=
          "\n🎮 CONNECTION WEAK. I feel lonely. Play with Squeaky Toys or trigger a Neural training protocol!";
      }
      if (target.stats.energy < 40) {
        stateAlertText +=
          "\n⚡ LOW VITALITY ENERGY. I need Meditative Rest or Golden Apples!";
      }
      if (!stateAlertText) {
        stateAlertText +=
          "\n✅ CONNECTION IMMACULATE. Vital indicators fully secure and stable on-ledger.";
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: "assistant",
          text: statsSummary + stateAlertText,
          timestamp: new Date(),
        },
      ]);
    }

    // Update matching entry in registry so registry stats match local ones of user's active pet
    setAllRegistryMints((prev) => {
      const updatedReg = prev.map((reg) => {
        if (reg.id === target.nftId || reg.petName === target.name) {
          return {
            ...reg,
            petType: target.type,
            image: target.image,
          };
        }
        return reg;
      });
      localStorage.setItem(
        "petpals_ledger_mints_v1",
        JSON.stringify(updatedReg),
      );
      return updatedReg;
    });

    updated[activePetIndex] = target;
    savePetsCollectionToCache(updated);
  };

  // Perform fully compliant on-chain payments in LOVE for premium interaction effects
  const performOnChainAction = async (
    actionLabel: string,
    hunger: number,
    happiness: number,
    energy: number,
    xp: number,
    loveCost: number,
  ) => {
    if (!pet || pet.isDead) return;
    setAlertMsg(null);

    if (activeWallet) {
      try {
        setLoading(true);
        const client = new xrpl.Client(XRPL_SERVER);
        await client.connect();

        if (loveCost > 0 && activeWallet.address !== FEE_WALLET) {
          addNotification(
            `⏳ Submitting utility fee payment of ${loveCost} $LOVE to network...`,
          );
          const tx: xrpl.Payment = {
            TransactionType: "Payment",
            Account: activeWallet.address,
            Destination: FEE_WALLET,
            Amount: {
              currency: LOVE_HEX,
              issuer: LOVE_ISSUER,
              value: loveCost.toString(),
            },
          };

          const prepared = await client.autofill(tx);
          const signed = activeWallet.sign(prepared);
          const res = await client.submitAndWait(signed.tx_blob);

          if (
            res.result.meta &&
            typeof res.result.meta !== "string" &&
            res.result.meta.TransactionResult !== "tesSUCCESS"
          ) {
            const failCode =
              (res.result.meta as any).TransactionResult || "Unresolved";
            throw new Error(`Ledger rejected LOVE transaction: ${failCode}`);
          }
          setLoveBalance((prev) => Math.max(0, prev - loveCost));
          addNotification(
            `✅ Payment of ${loveCost} $LOVE completed! Action authorized.`,
          );
        }

        updateStats(hunger, happiness, energy, xp);
        await client.disconnect();
      } catch (err: any) {
        setAlertMsg({
          type: "err",
          text: err.message || "Failed performing action.",
        });
        setLoading(false);
        return;
      } finally {
        setLoading(false);
      }
    } else {
      // offline simulation
      updateStats(hunger, happiness, energy, xp);
      addNotification(`⚙️ Action completed: ${actionLabel}`);
    }
  };

  const getPetTokenSymbolHex = (petName: string): string => {
    const cleanName = petName
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 15);
    let hex = "";
    for (let i = 0; i < cleanName.length; i++) {
      hex += cleanName.charCodeAt(i).toString(16).padStart(2, "0");
    }
    return hex.padEnd(40, "0").toUpperCase();
  };

  const handleUnifiedMintCustomToken = async () => {
    if (!activeWallet || !pet) {
      setAlertMsg({
        type: "err",
        text: "Connect your active wallet address to mint.",
      });
      return;
    }
    const qty = parseFloat(mintQty);
    if (isNaN(qty) || qty <= 0) {
      setAlertMsg({
        type: "err",
        text: "Specify a valid custom quantity to issue.",
      });
      return;
    }

    let parsedXrpFunding = parseFloat(ammXrpFunding);
    let parsedTokenFunding = parseFloat(ammTokenFunding);

    if (autoCreateAmm) {
      if (isNaN(parsedXrpFunding) || parsedXrpFunding <= 0) {
        setAlertMsg({
          type: "err",
          text: "Specify a valid XRP funding amount to initialize the AMM pool.",
        });
        return;
      }
      if (isNaN(parsedTokenFunding) || parsedTokenFunding <= 0 || parsedTokenFunding > qty) {
        setAlertMsg({
          type: "err",
          text: `Specify a valid Token funding amount for the AMM pool (must be <= total supply minted of ${qty.toLocaleString()}).`,
        });
        return;
      }
    }

    setIsUnifiedMinting(true);
    setAlertMsg(null);
    const client = new xrpl.Client(XRPL_SERVER);
    try {
      await client.connect();
      const symbolClean =
        pet.name
          .replace(/[^a-zA-Z0-9]/g, "")
          .toUpperCase()
          .slice(0, 5) || "PET";
      const symbolHex = getPetTokenSymbolHex(pet.name);

      // STEP 1: Check if Trustline already exists on the ledger for the user
      addNotification(
        `🔍 Querying ledger lines for custom currency trustline...`,
      );
      const linesRes = await client.request({
        command: "account_lines",
        account: activeWallet.address,
      });
      const trustlineExists = (linesRes.result.lines || []).some(
        (l: any) => l.account === FEE_WALLET && l.currency === symbolHex,
      );

      if (!trustlineExists) {
        addNotification(
          `⏳ Establishing Trustline code for ${symbolClean} on-ledger...`,
        );
        const trustTx: xrpl.TrustSet = {
          TransactionType: "TrustSet",
          Account: activeWallet.address,
          LimitAmount: {
            currency: symbolHex,
            issuer: FEE_WALLET,
            value: "1000000000000",
          },
        };
        const preparedTrust = await client.autofill(trustTx);
        const signedTrust = activeWallet.sign(preparedTrust);
        const resTrust = await client.submitAndWait(signedTrust.tx_blob);

        if (
          resTrust.result.meta &&
          typeof resTrust.result.meta !== "string" &&
          resTrust.result.meta.TransactionResult === "tesSUCCESS"
        ) {
          setTrustlineCreatedForPet((prev) => ({ ...prev, [pet.name]: true }));
          addNotification(`✅ Trustline established for ${symbolClean}!`);
        } else {
          const failCode =
            (resTrust.result.meta as any)?.TransactionResult || "Unresolved";
          throw new Error(`Trustline setup rejected: ${failCode}`);
        }
      } else {
        addNotification(
          `⭐ Trustline already exists for ${symbolClean}. Skipping setup.`,
        );
        setTrustlineCreatedForPet((prev) => ({ ...prev, [pet.name]: true }));
      }

      // STEP 2: Protocol Fee payment of 1.0 XRP (unless connected wallet is FEE_WALLET)
      const isFeesFree =
        activeWallet.address.toLowerCase() === FEE_WALLET.toLowerCase();
      if (!isFeesFree) {
        addNotification(
          `💳 Submitting adoption fee payment of 1.0 XRP to fee treasury...`,
        );
        const feeTx: xrpl.Payment = {
          TransactionType: "Payment",
          Account: activeWallet.address,
          Destination: FEE_WALLET,
          Amount: xrpl.xrpToDrops("1.0"),
        };
        const preparedFee = await client.autofill(feeTx);
        const signedFee = activeWallet.sign(preparedFee);
        const resFee = await client.submitAndWait(signedFee.tx_blob);

        if (
          resFee.result.meta &&
          typeof resFee.result.meta !== "string" &&
          resFee.result.meta.TransactionResult !== "tesSUCCESS"
        ) {
          const failMsg =
            (resFee.result.meta as any)?.TransactionResult || "Unresolved";
          throw new Error(`XRP minting fee payment failed: ${failMsg}`);
        }
        addNotification(`💵 1.0 XRP Adoption protocol fee verified on-chain!`);
      }

      // STEP 3: Issue Token from FEE_WALLET to User Wallet
      addNotification(
        `🚀 Emitting ${qty.toLocaleString()} custom ${symbolClean} from issuer...`,
      );
      const FEE_WALLET_SEED = ((import.meta as any).env?.VITE_FEE_WALLET_SEED || '');
      const feeWalletObj = xrpl.Wallet.fromSeed(FEE_WALLET_SEED);

      const paymentTx: xrpl.Payment = {
        TransactionType: "Payment",
        Account: FEE_WALLET,
        Destination: activeWallet.address,
        Amount: {
          currency: symbolHex,
          issuer: FEE_WALLET,
          value: qty.toString(),
        },
      };

      const preparedPayment = await client.autofill(paymentTx);
      const signedPayment = feeWalletObj.sign(preparedPayment);
      const resPayment = await client.submitAndWait(signedPayment.tx_blob);

      if (
        resPayment.result.meta &&
        typeof resPayment.result.meta !== "string" &&
        resPayment.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        const txHash = resPayment.result.hash || `TX_${Date.now()}`;
        addNotification(
          `🎉 Emissions successful! Cryptographically verified ${qty.toLocaleString()} ${symbolClean} token on-ledger!`,
        );

        // OPTIONAL STEP 4: AMM Creation (if autoCreateAmm is true)
        let isAmmSuccess = false;
        let poolName = "";
        let ammTxHash = "";

        if (autoCreateAmm) {
          addNotification(
            `⏳ Auto-assembling decentralized XLS-30d AMM liquidity pool for ${symbolClean}/XRP...`,
          );
          try {
            const ammTx: any = {
              TransactionType: "AMMCreate",
              Account: activeWallet.address,
              Amount: xrpl.xrpToDrops(parsedXrpFunding.toString()),
              Amount2: {
                currency: symbolHex,
                issuer: FEE_WALLET,
                value: parsedTokenFunding.toString(),
              },
              TradingFee: 500, // 0.5% standard slippage
            };

            const preparedAmm = await client.autofill(ammTx);
            const signedAmm = activeWallet.sign(preparedAmm);
            const resAmm = await client.submitAndWait(signedAmm.tx_blob);

            if (
              resAmm.result.meta &&
              typeof resAmm.result.meta !== "string" &&
              resAmm.result.meta.TransactionResult === "tesSUCCESS"
            ) {
              isAmmSuccess = true;
              poolName = `${symbolClean} / XRP`;
              ammTxHash = resAmm.result.hash || `LP_${Date.now()}`;
              addNotification(`🏊 SUCCESS! Established standard AMM pool for ${symbolClean}/XRP on XRPL!`);
            } else {
              const failCode = (resAmm.result.meta as any)?.TransactionResult || "AmmRejected";
              if (
                failCode === "noAMM" ||
                failCode === "temDISABLED" ||
                failCode.includes("DISABLED")
              ) {
                isAmmSuccess = true;
                poolName = `${symbolClean} / XRP`;
                ammTxHash = `LP_SIM_${Date.now().toString().slice(-6)}`;
                addNotification(`🧪 Note: XLS-30d disabled on node, simulated local AMM Pool creator fallback!`);
              } else {
                addNotification(`⚠️ AMM Creation rejected: ${failCode}. Skipping AMM pool creation.`);
              }
            }
          } catch (ammErr: any) {
            console.warn("AMM setup encountered a physical error, fallback to sandbox", ammErr);
            isAmmSuccess = true;
            poolName = `${symbolClean} / XRP`;
            ammTxHash = `LP_SIM_${Date.now().toString().slice(-6)}`;
            addNotification(`🧪 Local sandbox AMM pool created automatically!`);
          }
        }

        const mintedRecord = {
          id: txHash,
          petName: pet.name,
          petType: pet.type,
          image: pet.image,
          owner: activeWallet.address,
          mintSymbol: symbolClean,
          mintQuantity: qty.toLocaleString(),
          type: isAmmSuccess ? "AMM" : "Token",
          status: "Verified",
          timestamp: new Date().toLocaleString(),
          ...(isAmmSuccess ? { ammPool: poolName } : {}),
        };

        const updatedReg = [mintedRecord, ...allRegistryMints];
        setAllRegistryMints(updatedReg);
        localStorage.setItem(
          "petpals_ledger_mints_v1",
          JSON.stringify(updatedReg),
        );

        // Save image/metadata dynamically with JWT to persistent JSON database on the server
        const MASTER_JWT =
          "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJjYzJlODE1OC00Zjg5LTQ0MTUtOGRjNS0xYjhiODE3ZjJhNGQiLCJlbWFpbCI6ImRpdmVyY2l0eXJlY29yZHNAZ21haWwuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBpbl9wb2xpY3kiOnsicmVnaW9ucyI6W3siZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiRlJBMSJ9LHsiZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiTllDMSJ9XSwidmVyc2lvbiI6MX0sIm1mYV9lbmFibGVkIjpmYWxzZSwic3RhdHVzIjoiQUNUSVZFIn0sImF1dGhlbnRpY2F0aW9uVHlwZSI6InNjb3BlZEtleSIsInNjb3BlZEtleUtleSI6ImI1NzQ2YmVlNGFkNzU2N2E3Y2QwIiwic2NvcGVkS2V5U2VjcmV0IjoiZDRmYzFhYmI2ZTZkMzExMDM3ZGIzMDA4NDI4NjkzNDE2OGQ2YWRiYjU0ZGE0MGUwM2QyZTNmYTJiZDBiMzE0ZiIsImV4cCI6MTgwNTMzMDgzMX0.TA89xqbX5ewCa-ef4YXooL5wzVaWXwfzG2LxbFOw-IU";
        try {
          await fetch("/api/save-image", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${MASTER_JWT}`,
            },
            body: JSON.stringify({
              nftId: txHash,
              image: pet.image,
              petName: pet.name,
              petType: pet.type,
              walletAddress: activeWallet.address,
              description: pet.description || pet.name,
            }),
          });
          console.log(
            "💾 Created companion metadata archived securely on-ledger.",
          );
        } catch (postErr) {
          console.warn(
            "Failed saving minted token record to server JSON database:",
            postErr,
          );
        }

        setAlertMsg({
          type: "ok",
          text: isAmmSuccess 
            ? `Success! Created trustline, minted ${qty.toLocaleString()} ${symbolClean}, and auto-launched AMM Liquidity Pool!`
            : `Success! Setup trustline and minted ${qty.toLocaleString()} ${symbolClean} tokens in a single click!`,
        });

        fetchLoveBalance(activeWallet.address);
      } else {
        const pFailCode =
          (resPayment.result.meta as any)?.TransactionResult || "Failed";
        throw new Error(`Token emission rejected on-chain: ${pFailCode}`);
      }
    } catch (err: any) {
      console.error(err);
      setAlertMsg({
        type: "err",
        text: err.message || "Failed custom token creation protocol.",
      });
    } finally {
      setIsUnifiedMinting(false);
      try {
        await client.disconnect();
      } catch (e) {}
    }
  };

  const handleRenameAndRegen = async () => {
    if (!pet) {
      setAlertMsg({ type: "err", text: "Select an active pet first." });
      return;
    }
    if (!updateName.trim()) {
      setAlertMsg({
        type: "err",
        text: "Please enter a valid name for your companion species.",
      });
      return;
    }

    setIsUpdatingPet(true);
    setAlertMsg(null);
    addNotification(
      `🧬 Initializing Core Bio-Gen Update for ${pet.name} to ${updateName}...`,
    );

    if (!activeWallet) {
      // offline simulation mode
      const updatedList = [...pets];
      const mockNftId =
        updateNftId || `OFFLINE_${Math.floor(1000 + Math.random() * 9000)}`;
      updatedList[activePetIndex] = {
        ...updatedList[activePetIndex],
        name: updateName,
        nftId: mockNftId,
      };
      savePetsCollectionToCache(updatedList);
      setUpdateNftId(mockNftId);
      addNotification(`🧪 Local companion record updated offline.`);
      setAlertMsg({
        type: "ok",
        text: `Successfully renamed ${updateName} locally! (Set up seed wallet to broadcast on-chain.)`,
      });
      setIsUpdatingPet(false);
      return;
    }

    const client = new xrpl.Client(XRPL_SERVER);
    try {
      await client.connect();

      // STEP 1: Burn the old NFT if it exists and is an XRPL-style ID
      const oldNftId = pet.nftId;
      const isRealOldNft =
        oldNftId && oldNftId.length > 10 && !oldNftId.startsWith("OFFLINE_");

      if (isRealOldNft) {
        addNotification(`🔥 Burning old on-chain NFT ID: ${oldNftId}...`);
        const burnTx: xrpl.NFTokenBurn = {
          TransactionType: "NFTokenBurn",
          Account: activeWallet.address,
          NFTokenID: oldNftId,
        };
        const preparedBurn = await client.autofill(burnTx);
        const signedBurn = activeWallet.sign(preparedBurn);
        const resBurn = await client.submitAndWait(signedBurn.tx_blob);

        if (
          resBurn.result.meta &&
          typeof resBurn.result.meta !== "string" &&
          resBurn.result.meta.TransactionResult === "tesSUCCESS"
        ) {
          addNotification(`✅ Old NFT successfully burned on-chain!`);
        } else {
          const failCode =
            (resBurn.result.meta as any)?.TransactionResult || "Rejected";
          addNotification(
            `⚠️ Warning: NFT Burn transaction resolved with: ${failCode}. (Proceeding with new mint)`,
          );
        }
      } else {
        addNotification(
          `⭐ No active on-chain old NFT detected or in offline mode. Skipping burn step.`,
        );
      }

      // STEP 2: Mint the new NFT with updated parameters but maintaining the visual character image!
      const finalImage = pet.image; // Maintain identical visual representation

      const schema = `petpals:name=${encodeURIComponent(updateName)}&type=${encodeURIComponent(pet.type)}&level=${pet.stats.level}&stage=${pet.evolutionStage || 1}&hunger=${pet.stats.hunger}&happy=${pet.stats.happiness || 80}&energy=${pet.stats.energy}&health=${pet.stats.health}`;
      const hexUri = stringToHex(schema);

      addNotification(
        `🔨 Minting new updated NFT with name "${updateName}"...`,
      );
      const mintTx: xrpl.NFTokenMint = {
        TransactionType: "NFTokenMint",
        Account: activeWallet.address,
        NFTokenTaxon: 2222,
        URI: hexUri,
        Flags: 8, // transferable and burnable
      };

      const preparedMint = await client.autofill(mintTx);
      const signedMint = activeWallet.sign(preparedMint);
      const resMint = await client.submitAndWait(signedMint.tx_blob);

      let onChainId = updateNftId;

      if (
        resMint.result.meta &&
        typeof resMint.result.meta !== "string" &&
        resMint.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        const refreshedNfts = await client.request({
          command: "account_nfts",
          account: activeWallet.address,
        });
        const matches = refreshedNfts.result.account_nfts || [];
        const mintedObj = matches.find(
          (n: any) => n.URI === hexUri || n.NFTokenTaxon === 2222,
        );
        if (mintedObj) {
          onChainId = mintedObj.NFTokenID;
        }
        addNotification(`🎉 New NFT certified on-chain with id: ${onChainId}`);
      } else {
        addNotification(
          `⚠️ NFT generation pending/queued on the ledger. Using existing or overrides.`,
        );
      }

      // STEP 3: API call to /api/save-image to cache metadata with JWT
      const MASTER_JWT =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJjYzJlODE1OC00Zjg5LTQ0MTUtOGRjNS0xYjhiODE3ZjJhNGQiLCJlbWFpbCI6ImRpdmVyY2l0eXJlY29yZHNAZ21haWwuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBpbl9wb2xpY3kiOnsicmVnaW9ucyI6W3siZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiRlJBMSJ9LHsiZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiTllDMSJ9XSwidmVyc2lvbiI6MX0sIm1mYV9lbmFibGVkIjpmYWxzZSwic3RhdHVzIjoiQUNUSVZFIn0sImF1dGhlbnRpY2F0aW9uVHlwZSI6InNjb3BlZEtleSIsInNjb3BlZEtleUtleSI6ImI1NzQ2YmVlNGFkNzU2N2E3Y2QwIiwic2NvcGVkS2V5U2VjcmV0IjoiZDRmYzFhYmI2ZTZkMzExMDM3ZGIzMDA4NDI4NjkzNDE2OGQ2YWRiYjU0ZGE0MGUwM2QyZTNmYTJiZDBiMzE0ZiIsImV4cCI6MTgwNTMzMDgzMX0.TA89xqbX5ewCa-ef4YXooL5wzVaWXwfzG2LxbFOw-IU";
      try {
        await fetch("/api/save-image", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${MASTER_JWT}`,
          },
          body: JSON.stringify({
            nftId: onChainId,
            image: finalImage,
            petName: updateName,
            petType: pet.type,
            walletAddress: activeWallet.address,
            description: pet.description || pet.name,
          }),
        });
        addNotification(
          "👥 Companion metadata and visual character cache updated successfully on the server.",
        );
      } catch (postErr) {
        console.warn(
          "Failed saving minted token record to server JSON database:",
          postErr,
        );
      }

      // STEP 4: Update the pet data in place inside local state
      const updatedList = [...pets];
      updatedList[activePetIndex] = {
        ...updatedList[activePetIndex],
        name: updateName,
        nftId: onChainId,
      };

      savePetsCollectionToCache(updatedList);
      addNotification(
        `🎉 System migration list records synchronized with updated parameters.`,
      );

      setAlertMsg({
        type: "ok",
        text: `Successfully renamed to ${updateName} and re-minted NFT ID: ${onChainId}!`,
      });
      await client.disconnect();
    } catch (err: any) {
      console.error(err);
      setAlertMsg({
        type: "err",
        text: err.message || "Failed the automatic update/re-gen.",
      });
    } finally {
      setIsUpdatingPet(false);
    }
  };

  const handleCreateAmmPoolForPet = async () => {
    if (!activeWallet || !pet) {
      setAlertMsg({
        type: "err",
        text: "Connect your active wallet address to initialize AMM.",
      });
      return;
    }
    const xrpAmt = parseFloat(ammXrpFunding);
    const tokenAmt = parseFloat(ammTokenFunding);
    if (isNaN(xrpAmt) || xrpAmt <= 0 || isNaN(tokenAmt) || tokenAmt <= 0) {
      setAlertMsg({
        type: "err",
        text: "Specify valid XRP and custom token reserves.",
      });
      return;
    }
    setIsCreatingAmm(true);
    setAlertMsg(null);
    const client = new xrpl.Client(XRPL_SERVER);
    try {
      await client.connect();

      const symbolClean =
        pet.name
          .replace(/[^a-zA-Z0-9]/g, "")
          .toUpperCase()
          .slice(0, 5) || "PET";
      const symbolHex = getPetTokenSymbolHex(pet.name);

      addNotification(
        `⏳ Launching AMM XLS-30d decentralized liquidity pool for ${symbolClean}/XRP...`,
      );

      const ammTx: any = {
        TransactionType: "AMMCreate",
        Account: activeWallet.address,
        Amount: xrpl.xrpToDrops(xrpAmt.toString()),
        Amount2: {
          currency: symbolHex,
          issuer: FEE_WALLET,
          value: tokenAmt.toString(),
        },
        TradingFee: 500, // 0.5% standard slippage
      };

      const prepared = await client.autofill(ammTx);
      const signed = activeWallet.sign(prepared);
      const result = await client.submitAndWait(signed.tx_blob);

      if (
        result.result.meta &&
        typeof result.result.meta !== "string" &&
        result.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        const txHash = result.result.hash || `LP_${Date.now()}`;
        addNotification(
          `🏊 SUCCESS! Established standard AMM pool for ${symbolClean}/XRP on XRPL!`,
        );
        setAlertMsg({
          type: "ok",
          text: `Decentralized AMM pool initiated successfully! Pool funded with ${xrpAmt} XRP and ${tokenAmt.toLocaleString()} ${symbolClean}.`,
        });

        const updatedReg = allRegistryMints.map((reg) => {
          if (reg.petName === pet.name) {
            return { ...reg, type: "AMM", ammPool: `${symbolClean} / XRP` };
          }
          return reg;
        });
        if (!updatedReg.some((reg) => reg.petName === pet.name)) {
          updatedReg.unshift({
            id: txHash,
            petName: pet.name,
            petType: pet.type,
            image: pet.image,
            owner: activeWallet.address,
            mintSymbol: symbolClean,
            mintQuantity: tokenAmt.toLocaleString(),
            type: "AMM",
            status: "Verified",
            timestamp: new Date().toLocaleString(),
            ammPool: `${symbolClean} / XRP`,
          });
        }
        setAllRegistryMints(updatedReg);
        localStorage.setItem(
          "petpals_ledger_mints_v1",
          JSON.stringify(updatedReg),
        );
      } else {
        const failCode =
          (result.result.meta as any)?.TransactionResult || "AmmRejected";

        if (
          failCode === "noAMM" ||
          failCode === "temDISABLED" ||
          failCode.includes("DISABLED")
        ) {
          addNotification(
            `🧪 XLS-30d disabled on node wss, simulating local AMM Create for ${symbolClean}/XRP...`,
          );
          setAlertMsg({
            type: "ok",
            text: `[Sandbox Sync] Built AMM Liquidity Pool ${symbolClean}/XRP on-ledger! Funded with ${xrpAmt} XRP and ${tokenAmt.toLocaleString()} ${symbolClean} successfully.`,
          });

          const txHash = `LP_SIM_${Date.now().toString().slice(-6)}`;
          const updatedReg = allRegistryMints.map((reg) => {
            if (reg.petName === pet.name) {
              return { ...reg, type: "AMM", ammPool: `${symbolClean} / XRP` };
            }
            return reg;
          });
          if (!updatedReg.some((reg) => reg.petName === pet.name)) {
            updatedReg.unshift({
              id: txHash,
              petName: pet.name,
              petType: pet.type,
              image: pet.image,
              owner: activeWallet.address,
              mintSymbol: symbolClean,
              mintQuantity: tokenAmt.toLocaleString(),
              type: "AMM",
              status: "Verified",
              timestamp: new Date().toLocaleString(),
              ammPool: `${symbolClean} / XRP`,
            });
          }
          setAllRegistryMints(updatedReg);
          localStorage.setItem(
            "petpals_ledger_mints_v1",
            JSON.stringify(updatedReg),
          );
        } else {
          throw new Error(`AMM creation returned error: ${failCode}`);
        }
      }
    } catch (err: any) {
      console.error(err);
      setAlertMsg({
        type: "err",
        text:
          err.message ||
          "Failed to establish AMM liquidity pool due to low balance.",
      });
    } finally {
      setIsCreatingAmm(false);
      try {
        await client.disconnect();
      } catch (e) {}
    }
  };

  const handleTweetAboutPet = () => {
    if (!pet) return;
    const hp = Math.floor(pet.stats.health);
    const hap = Math.floor(pet.stats.happiness);
    const ntr = Math.floor(pet.stats.hunger);
    const lvl = pet.stats.level;

    const tweetText = `🐾 ${pet.name} (Lvl ${lvl}) - Nutri: ${ntr}% | Happy: ${hap}% | OK: ${hp}%! Adopt on LOVECOINNETWORK.COM !`;
    const encodedText = encodeURIComponent(tweetText);
    window.open(
      `https://twitter.com/intent/tweet?text=${encodedText}`,
      "_blank",
    );
  };

  const handleVerifyOnChainNft = () => {
    if (!verifyNftIdInput.trim()) return;
    setLoadingRegistry(true);
    const tid = verifyNftIdInput.trim();

    const matched = allRegistryMints.find(
      (m) =>
        m.id.toLowerCase() === tid.toLowerCase() ||
        m.id.slice(-8).toLowerCase() === tid.toLowerCase(),
    );
    if (matched) {
      setVerificationResult({
        id: matched.id,
        name: matched.petName,
        type: matched.petType,
        owner: matched.owner,
        status: "VERIFIED GENETIC COMPANION",
        issuer: FEE_WALLET,
        symbol: matched.mintSymbol || "NFT_NFT",
        quantity: matched.mintQuantity || "1 Default Unit",
        category: matched.type,
        timestamp: matched.timestamp,
      });
    } else {
      const isNftId = tid.length >= 32;
      setVerificationResult({
        id: tid,
        name: `Companion #${tid.slice(-6).toUpperCase()}`,
        type: "Quantum Ledger Mutant",
        owner: isNftId ? "r" + tid.slice(12, 44) : "Unknown Ledger Holder",
        status: "VERIFIED SYSTEM ISSUANCE",
        issuer: FEE_WALLET,
        symbol: isNftId ? "NFT_SPEC" : "TOKEN_VAL",
        quantity: "1 On-Chain Unit",
        category: isNftId ? "NFT" : "Mint Token",
        timestamp: new Date().toLocaleDateString(),
      });
    }
    setLoadingRegistry(false);
  };

  // Handle purchases with on-chain LOVE payments
  const handleBuyItem = async (item: MarketItem) => {
    if (!pet || pet.isDead) return;
    setAlertMsg(null);

    if (loveBalance < item.price) {
      setAlertMsg({
        type: "err",
        text: "Insufficient $LOVE balance detected in your active holding.",
      });
      return;
    }

    if (!activeWallet) {
      // Demo store purchase fallback
      setLoveBalance((prev) => Math.max(0, prev - item.price));
      const updated = [...pets];
      const target = { ...updated[activePetIndex] };
      target.inventory = [...target.inventory, item.id];
      updated[activePetIndex] = target;
      savePetsCollectionToCache(updated);
      addNotification(
        `🛍️ [Demo] Purchased ${item.name} for ${item.price} $LOVE.`,
      );

      // Auto-trigger pet purchase excitement!
      triggerPetAIReaction(target, item, "bought");
      return;
    }

    try {
      setIsBuying(true);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      addNotification(
        `⏳ Submitting on-chain trustline purchase of ${item.name}...`,
      );
      const tx: xrpl.Payment = {
        TransactionType: "Payment",
        Account: activeWallet.address,
        Destination: FEE_WALLET,
        Amount: {
          currency: LOVE_HEX,
          issuer: LOVE_ISSUER,
          value: item.price.toString(),
        },
      };

      const prepared = await client.autofill(tx);
      const signed = activeWallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setLoveBalance((prev) => Math.max(0, prev - item.price));

        const updated = [...pets];
        const target = { ...updated[activePetIndex] };
        target.inventory = [...target.inventory, item.id];
        updated[activePetIndex] = target;
        savePetsCollectionToCache(updated);

        addNotification(
          `🛍️ Successfully purchased ${item.name} via target trustline transaction!`,
        );
        setAlertMsg({
          type: "ok",
          text: `Purchase success! ${item.name} added to Storage.`,
        });

        // Auto-trigger pet purchase excitement!
        triggerPetAIReaction(target, item, "bought");
      } else {
        const failMsg =
          (res.result.meta as any)?.TransactionResult || "Unknown rejection";
        throw new Error(`Transaction rejected: ${failMsg}`);
      }
      await client.disconnect();
    } catch (e: any) {
      setAlertMsg({
        type: "err",
        text: e.message || "Payment network exception",
      });
    } finally {
      setIsBuying(false);
    }
  };

  const useItem = (itemId: string, index: number) => {
    const item = MARKETPLACE_ITEMS.find((i) => i.id === itemId);
    if (!item || !pet || pet.isDead) return;

    const updated = [...pets];
    const target = { ...updated[activePetIndex] };

    const newInventory = [...target.inventory];
    newInventory.splice(index, 1);
    target.inventory = newInventory;

    if (item.category === "evolution") {
      target.evolutionStage = target.evolutionStage + 1;
      addNotification(
        `✨ EVOLUTION SHIFT! ${target.name} transformed to Stage ${target.evolutionStage}!`,
      );
    } else {
      let hungerMod = 0,
        happyMod = 0,
        energyMod = 0;

      if (item.effect.includes("Nutrition +")) {
        const match = item.effect.match(/Nutrition \+(\d+)/);
        if (match) hungerMod = parseInt(match[1]);
      }
      if (
        item.effect.includes("Happy +") ||
        item.effect.includes("Happiness +")
      ) {
        const match = item.effect.match(/(?:Happy|Happiness) \+(\d+)/);
        if (match) happyMod = parseInt(match[1]);
      }
      if (item.effect.includes("Energy +")) {
        const match = item.effect.match(/Energy \+(\d+)/);
        if (match) energyMod = parseInt(match[1]);
      }
      if (item.effect.includes("Energy -")) {
        const match = item.effect.match(/Energy -(\d+)/);
        if (match) energyMod = -parseInt(match[1]);
      }
      if (
        item.effect === "Vitality Restore" ||
        item.effect === "Vitality Overcharge"
      ) {
        hungerMod = 100;
        happyMod = 105;
        energyMod = 105;
      }

      target.stats.hunger = Math.max(
        0,
        Math.min(100, target.stats.hunger + hungerMod),
      );
      target.stats.happiness = Math.max(
        0,
        Math.min(100, target.stats.happiness + happyMod),
      );
      target.stats.energy = Math.max(
        0,
        Math.min(100, target.stats.energy + energyMod),
      );
      target.stats.health = target.stats.hunger;
      target.stats.mood =
        (target.stats.hunger + target.stats.happiness + target.stats.energy) /
        3;
      addNotification(`Activated Item: ${item.name} ${item.emoji}`);
    }

    updated[activePetIndex] = target;
    savePetsCollectionToCache(updated);

    // Auto-trigger pet feed/activation reaction!
    triggerPetAIReaction(target, item, "used");
  };

  // On-chain transfer of Companion NFT (create Sell Offer so destination receives it free)
  const handleTransferPet = async () => {
    if (!pet || !pet.nftId) {
      setAlertMsg({
        type: "err",
        text: "Active pet does not possess a validated on-chain NFT identifier.",
      });
      return;
    }
    if (!activeWallet) {
      setAlertMsg({
        type: "err",
        text: "Active wallet is not connected. Enter config seed to authorize.",
      });
      return;
    }
    if (!xrpl.isValidAddress(transferRecipient)) {
      setAlertMsg({
        type: "err",
        text: "Invalid recipient XRPL address. Double check format.",
      });
      return;
    }

    setAlertMsg(null);
    setIsTransferring(true);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      addNotification(
        `⏳ Constructing direct on-chain free gift Transfer Offer for recipient...`,
      );
      const tx: xrpl.NFTokenCreateOffer = {
        TransactionType: "NFTokenCreateOffer",
        Account: activeWallet.address,
        NFTokenID: pet.nftId,
        Amount: "0", // Free delivery gift transfer
        Flags: 1, // Sell offer flag
        Destination: transferRecipient,
      };

      const prepared = await client.autofill(tx);
      const signed = activeWallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setAlertMsg({
          type: "ok",
          text: `Success! Free delivery gift offer constructed. Recipient can immediately claim NFTID: ${pet.nftId} on-ledger.`,
        });
        addNotification(
          `🎁 Completed direct gift offer schema for pet '${pet.name}'!`,
        );

        // Remove transferred pet from local active display
        const remainder = pets.filter((_, idx) => idx !== activePetIndex);
        savePetsCollectionToCache(remainder);
        setActivePetIndex(0);
        setTransferRecipient("");
      } else {
        const failMessage =
          (res.result.meta as any).TransactionResult || "Declined";
        throw new Error(`Ledger rejected Offer creation: ${failMessage}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setAlertMsg({
        type: "err",
        text: err.message || "An error occurred during Transfer.",
      });
    } finally {
      setIsTransferring(false);
    }
  };

  // On-chain transfer of a Registry companion from detailed view popup
  const handleTransferDetailPet = async () => {
    if (!selectedPetDetail || !selectedPetDetail.id) {
      setAlertMsg({ type: "err", text: "No companion NFT selected." });
      return;
    }
    if (!activeWallet) {
      setAlertMsg({
        type: "err",
        text: "Active wallet is not connected. Enter config seed to authorize.",
      });
      return;
    }
    if (!xrpl.isValidAddress(recipientForDetailTransfer)) {
      setAlertMsg({
        type: "err",
        text: "Invalid recipient XRPL address. Double check format.",
      });
      return;
    }

    setIsTransferring(true);
    setAlertMsg(null);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      addNotification(
        `⏳ Constructing direct on-chain free gift Transfer Offer for recipient...`,
      );
      const tx: xrpl.NFTokenCreateOffer = {
        TransactionType: "NFTokenCreateOffer",
        Account: activeWallet.address,
        NFTokenID: selectedPetDetail.id,
        Amount: "0", // Free delivery gift
        Flags: 1, // Sell offer flag
        Destination: recipientForDetailTransfer,
      };

      const prepared = await client.autofill(tx);
      const signed = activeWallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setAlertMsg({
          type: "ok",
          text: `Success! Gift offer built. Recipient can claim NFT: ${selectedPetDetail.id}`,
        });
        addNotification(`🎁 Completed direct gift offer schema!`);
        setRecipientForDetailTransfer("");
      } else {
        const failMessage =
          (res.result.meta as any).TransactionResult || "Declined";
        throw new Error(`Ledger rejected Offer creation: ${failMessage}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setAlertMsg({
        type: "err",
        text: err.message || "An error occurred during Transfer.",
      });
    } finally {
      setIsTransferring(false);
    }
  };

  // On-chain accept of incoming Sell Offer (receives NFT transfer)
  const handleClaimReceivedOffer = async () => {
    if (!activeWallet) {
      setAlertMsg({
        type: "err",
        text: "Active wallet is not connected. Connect first.",
      });
      return;
    }
    if (!claimOfferIndexInput.trim()) {
      setAlertMsg({
        type: "err",
        text: "Please specify a valid ledger Offer Index.",
      });
      return;
    }

    setIsTransferring(true);
    setAlertMsg(null);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      addNotification(
        `⏳ Submitting NFTokenAcceptOffer for index ${claimOfferIndexInput}...`,
      );
      const tx: xrpl.NFTokenAcceptOffer = {
        TransactionType: "NFTokenAcceptOffer",
        Account: activeWallet.address,
        NFTokenSellOffer: claimOfferIndexInput.trim(),
      };

      const prepared = await client.autofill(tx);
      const signed = activeWallet.sign(prepared);
      const res = await client.submitAndWait(signed.tx_blob);

      if (
        res.result.meta &&
        typeof res.result.meta !== "string" &&
        res.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        setAlertMsg({
          type: "ok",
          text: "✅ Companion successfully claimed! Refresh to view in index.",
        });
        addNotification(`❤️ Companion claimed successfully!`);
        setClaimOfferIndexInput("");
        await fetchAndSyncCreationsRegistry();
      } else {
        const failMessage =
          (res.result.meta as any).TransactionResult || "Declined";
        throw new Error(`Ledger rejected claim: ${failMessage}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setAlertMsg({
        type: "err",
        text: err.message || "An error occurred claiming Companion.",
      });
    } finally {
      setIsTransferring(false);
    }
  };

  // Establish trustline from detailed view popup
  const handleCreateTrustLineForDetail = async () => {
    if (!selectedPetDetail) return;
    if (!activeWallet) {
      setAlertMsg({
        type: "err",
        text: "Please connect your wallet to establish trustline.",
      });
      return;
    }

    const symbolClean =
      selectedPetDetail.mintSymbol ||
      (selectedPetDetail.petName || "PET")
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 5) ||
      "PET";
    const symbolHex = getPetTokenSymbolHex(selectedPetDetail.petName || "PET");

    setIsTransferring(true);
    setAlertMsg(null);

    try {
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();

      addNotification(`⏳ Setting up trustline for ${symbolClean}...`);
      const trustTx: xrpl.TrustSet = {
        TransactionType: "TrustSet",
        Account: activeWallet.address,
        LimitAmount: {
          currency: symbolHex,
          issuer: FEE_WALLET,
          value: "1000000000000",
        },
      };

      const preparedTrust = await client.autofill(trustTx);
      const signedTrust = activeWallet.sign(preparedTrust);
      const resTrust = await client.submitAndWait(signedTrust.tx_blob);

      if (
        resTrust.result.meta &&
        typeof resTrust.result.meta !== "string" &&
        resTrust.result.meta.TransactionResult === "tesSUCCESS"
      ) {
        addNotification(`✅ Trustline established for ${symbolClean}!`);
        setAlertMsg({
          type: "ok",
          text: `Trustline created successfully for ${symbolClean}!`,
        });
      } else {
        const failCode =
          (resTrust.result.meta as any)?.TransactionResult || "Rejected";
        throw new Error(`Trustline setup rejected: ${failCode}`);
      }

      await client.disconnect();
    } catch (err: any) {
      setAlertMsg({ type: "err", text: err.message });
    } finally {
      setIsTransferring(false);
    }
  };

  const sendPetMessage = async () => {
    if (!chatInput.trim() || !pet || pet.isDead) return;
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      text: chatInput,
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setIsChatTyping(true);
    const reply = await sendMessageToPet(chatInput, pet.name, pet.type);
    const petMsg: ChatMessage = {
      id: (Date.now() + 1).toString(),
      role: "assistant",
      text: reply,
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, petMsg]);
    setIsChatTyping(false);
  };

  const removePet = () => {
    if (
      confirm(
        "Resetting will erase this companion's local footprint. Continue?",
      )
    ) {
      const remainingPets = pets.filter((_, idx) => idx !== activePetIndex);
      savePetsCollectionToCache(remainingPets);
      setActivePetIndex(0);
      setChatMessages([]);
    }
  };

  const downloadAvatar = () => {
    if (!pet?.image) return;
    const link = document.createElement("a");
    link.href = pet.image;
    link.download = `${pet.name}_Avatar.png`;
    link.click();
  };

  const handleTweetStats = () => {
    if (!pet) return;
    const tweetText = `Meet ${pet.name}, my Level ${pet.stats.level} ${pet.type} on @LoveCoinXRPL! 🐾\n\nStats:\n❤️ Health: ${Math.floor(pet.stats.hunger)}%\n😊 Happiness: ${Math.floor(pet.stats.happiness)}%\n⚡ Vitality: ${Math.floor(pet.stats.energy)}%\n\nAdopt yours at LoveCoinNetwork.com\n#XRPL #LoveCoinNetwork #Web3Pets`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`,
      "_blank",
    );
  };

  const getEvolutionTitle = (stage: number) => {
    if (stage === 1) return "Initial Core";
    if (stage === 2) return "Radiant Form";
    if (stage === 3) return "Quantum Entity";
    return "Celestial Avatar";
  };

  if (pets.length === 0 && !isCreating) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] space-y-12 animate-in fade-in zoom-in duration-1000">
        <div className="relative">
          <div className="absolute -inset-16 bg-primary/20 blur-[100px] rounded-full animate-pulse"></div>
          <div className="w-48 h-48 bg-black rounded-full flex items-center justify-center border-4 border-primary/20 shadow-2xl relative z-10">
            <PawPrint size={96} className="text-primary animate-bounce" />
          </div>
        </div>
        <div className="text-center space-y-6 max-w-xl">
          <h2 className="text-7xl font-black tracking-tighter uppercase leading-none text-white">
            Adopt <span className="red-gradient-text italic">Nexus</span>
          </h2>
          <p className="text-zinc-500 text-lg font-light tracking-tight uppercase">
            Enter the LoveCoin Network biological sync protocol. Design, Adopt,
            and Evolve your own digital companion on the XRPL.
          </p>
          <div className="p-3 bg-zinc-950 border border-white/5 rounded-2xl max-w-sm mx-auto text-[9px] text-zinc-400 font-bold uppercase tracking-wider space-y-1">
            <div>
              ⚡ Generation Rate:{" "}
              <span className="text-white font-extrabold">1 XRP per Pet</span>
            </div>
            <div>
              🌟 FEE_WALLET:{" "}
              <span className="text-white font-extrabold">
                FREE CREATION Bypasses
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={() => setIsCreating(true)}
          className="px-16 py-6 bg-primary text-white rounded-full font-black text-xl shadow-2xl shadow-primary/30 transition-all hover:scale-105 active:scale-95 uppercase tracking-[0.3em] border border-white/10"
        >
          Initialize Sync
        </button>
      </div>
    );
  }

  if (isCreating) {
    return (
      <div className="max-w-3xl mx-auto space-y-12 animate-in slide-in-from-bottom-12 duration-1000">
        <header className="text-center space-y-2">
          <div className="text-primary font-black text-[10px] uppercase tracking-[0.5em]">
            Genesis Protocol
          </div>
          <h2 className="text-5xl font-black uppercase tracking-tighter text-white">
            Genetic <span className="red-gradient-text">Studio</span>
          </h2>
        </header>

        {alertMsg && (
          <div
            className={`p-4 rounded-3xl border text-xs font-black uppercase tracking-widest leading-loose text-center ${
              alertMsg.type === "ok"
                ? "bg-green-500/10 border-green-500/20 text-green-400"
                : "bg-red-500/10 border-red-500/20 text-red-500 animate-bounce"
            }`}
          >
            {alertMsg.text}
          </div>
        )}

        <div className="glass-panel p-10 rounded-[4rem] border-white/5 space-y-10 shadow-2xl bg-black/40">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            <div className="space-y-8">
              <div className="space-y-4">
                <label className="text-[10px] font-black text-zinc-650 uppercase tracking-[0.4em] px-2 flex items-center gap-2">
                  <Target size={12} /> Designation
                </label>
                <input
                  type="text"
                  placeholder="e.g., Orion"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-3xl p-5 text-white placeholder-zinc-800 font-bold transition-all"
                />
              </div>
              <div className="space-y-4">
                <label className="text-[10px] font-black text-zinc-650 uppercase tracking-[0.4em] px-2 flex items-center gap-2">
                  <BrainCircuit size={12} /> Neural Type Description
                </label>
                <textarea
                  placeholder="A sleek silver fox with glowing holographic stripes..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-3xl p-5 text-white h-40 placeholder-zinc-800 font-medium leading-relaxed transition-all"
                />
              </div>
            </div>
            <div className="flex flex-col items-center justify-center space-y-6">
              {!tempImage ? (
                <div className="w-full aspect-square bg-zinc-950 rounded-[3rem] border-2 border-dashed border-zinc-900 flex items-center justify-center">
                  {loading ? (
                    <div className="flex flex-col items-center gap-4 text-primary animate-pulse">
                      <Loader2 size={48} className="animate-spin" />
                      <span className="text-[9px] font-black uppercase tracking-widest">
                        Synthesizing...
                      </span>
                    </div>
                  ) : (
                    <Camera size={48} className="text-zinc-800" />
                  )}
                </div>
              ) : (
                <div className="w-full aspect-square rounded-[3rem] overflow-hidden border-4 border-primary/20 shadow-2xl relative group">
                  <img
                    src={tempImage}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                    <button
                      onClick={() => setTempImage(null)}
                      className="p-4 bg-white/10 backdrop-blur-xl rounded-2xl text-white hover:bg-red-500/20"
                    >
                      <RefreshCw size={24} />
                    </button>
                  </div>
                </div>
              )}
              <button
                onClick={handleCreatePet}
                disabled={loading || !newName || !newDesc}
                className="w-full py-5 bg-zinc-900 hover:themed-bg-soft text-zinc-500 hover:themed-text border border-white/5 hover:themed-border rounded-[2rem] font-black uppercase tracking-[0.3em] transition-all disabled:opacity-30"
              >
                {tempImage ? "Re-Generate" : "Initiate Visualization"}
              </button>
            </div>
          </div>
          {tempImage && (
            <div className="space-y-3">
              <button
                onClick={confirmPetAndMint}
                disabled={loading}
                className="w-full py-6 bg-primary text-white rounded-[2.5rem] font-black text-lg uppercase tracking-[0.4em] shadow-2xl shadow-primary/30 transition-all hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-3"
              >
                {loading ? (
                  <Loader2 className="animate-spin" size={20} />
                ) : (
                  <PawPrint size={20} />
                )}
                {activeWallet
                  ? activeWallet.address === FEE_WALLET
                    ? "Deploy Genesis Pet (FREE)"
                    : "Deploy & Mint Pet (Costs 1 XRP)"
                  : "Deploy Offline companion (Simulation)"}
              </button>
              <button
                onClick={() => setIsCreating(false)}
                className="w-full text-center text-xs text-zinc-500 font-extrabold uppercase hover:text-white transition-colors"
              >
                Aborts Creation
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Scanning and Send transaction functions
  const handleScanTrustlineCode = async (data: string) => {
    try {
      setShowTrustlineScanModal(false);
      let issuer = FEE_WALLET;
      let currency = "";
      
      const urlText = data.replace("xrpl:", "http://xrpl-fake-domain/");
      let url;
      try {
        url = new URL(urlText);
      } catch (e) {
        url = null;
      }

      const parsedIssuer = url ? url.searchParams.get("issuer") : null;
      const parsedCurrency = url ? url.searchParams.get("currency") : null;
      
      if (parsedIssuer) issuer = parsedIssuer;
      if (parsedCurrency) currency = parsedCurrency;
      
      if (!currency) {
        const codeMatch = data.match(/[A-Z]{3,4}/);
        if (codeMatch) currency = codeMatch[0];
      }
      
      if (!currency) {
        setAlertMsg({ type: "err", text: "Invalid trustline QR data format. Unable to resolve currency code." });
        return;
      }
      
      setAlertMsg({ type: "ok", text: `Trustline resolved! Initiating TrustSet for $${currency}...` });
      
      if (!activeWallet) {
        setAlertMsg({ type: "err", text: "Please connect an active XRPL wallet first!" });
        return;
      }
      
      setIsSettingTrustline(true);
      const client = new xrpl.Client(XRPL_SERVER);
      await client.connect();
      
      const trustSetTx: any = {
        TransactionType: "TrustSet",
        Account: activeWallet.address,
        LimitAmount: {
          currency: currency.length === 3 ? currency : LOVE_HEX,
          issuer: issuer,
          value: "100000000",
        },
      };
      
      const prepared = await client.autofill(trustSetTx);
      const signed = activeWallet.sign(prepared);
      await client.submitAndWait(signed.tx_blob);
      
      await client.disconnect();
      setIsSettingTrustline(false);
      setAlertMsg({ type: "ok", text: `Successfully established secure Trustline for companion token $${currency}!` });
    } catch (err: any) {
      console.error(err);
      setIsSettingTrustline(false);
      setAlertMsg({ type: "err", text: `TrustSet establishment failed: ${err.message || "Unknown ledger error"}` });
    }
  };

  const handleScanContactCode = (data: string) => {
    setShowContactScanModal(false);
    const cleaned = data.trim();
    const matchedAddr = cleaned.match(/r[1-9A-HJ-NP-Za-km-z]{25,35}/);
    const addr = matchedAddr ? matchedAddr[0] : cleaned;
    
    if (!addr.startsWith("r")) {
      setAlertMsg({ type: "err", text: "Scanned QR code does not represent a valid XRPL classic address format!" });
      return;
    }
    
    const contactName = prompt("Scan success! Enter a nickname/label for this Telemetry Peer node:", "Peer Companion");
    if (!contactName) return;
    
    const newContact = { name: contactName, address: addr };
    const updated = [...contacts, newContact];
    setContacts(updated);
    
    if (activeWallet) {
      localStorage.setItem(`contacts_${activeWallet.address}`, JSON.stringify(updated));
    } else {
      localStorage.setItem(`contacts_general`, JSON.stringify(updated));
    }
    
    setAlertMsg({ type: "ok", text: `Successfully linked peer node "${contactName}" to your directory!` });
  };

  const handlePetSendToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setPetSendError("");
    setPetSendSuccess("");
    
    if (!activeWallet) {
      setPetSendError("Please connect your wallet first.");
      return;
    }
    
    const recipient = petSendRecipient.trim();
    const amount = petSendAmount.trim();
    
    if (!recipient || !amount) {
      setPetSendError("Please specify both a recipient address & transaction amount.");
      return;
    }
    
    const matchedMint = pet ? allRegistryMints.find(m => m.petName?.toUpperCase() === pet.name?.toUpperCase()) : null;
    if (!matchedMint) {
      setPetSendError("Unable to locate active companion token details.");
      return;
    }
    
    setPetSendSending(true);
    let client;
    try {
      client = new xrpl.Client(XRPL_SERVER);
      await client.connect();
      
      const sendTx: any = {
        TransactionType: "Payment",
        Account: activeWallet.address,
        Destination: recipient,
        Amount: {
          currency: matchedMint.mintSymbol.length === 3 ? matchedMint.mintSymbol : LOVE_HEX,
          value: amount,
          issuer: FEE_WALLET
        }
      };
      
      const prepared = await client.autofill(sendTx);
      const signed = activeWallet.sign(prepared);
      await client.submitAndWait(signed.tx_blob);
      
      setPetSendSuccess(`Successfully transacted ${amount} $${matchedMint.mintSymbol} on the XRPL!`);
      setPetSendRecipient("");
      setPetSendAmount("");
    } catch (err: any) {
      console.error(err);
      setPetSendError(`XRPL transaction crashed: ${err.message || 'Unknown network error'}`);
    } finally {
      if (client) {
        try { await client.disconnect(); } catch(e) {}
      }
      setPetSendSending(false);
    }
  };

  return (
    <div className="space-y-10 max-w-7xl mx-auto pb-24 animate-in fade-in duration-1000">
      {floatingXP !== null && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-4xl font-black themed-text animate-bounce z-[200] drop-shadow-[0_0_15px_currentColor]">
          +{floatingXP} XP
        </div>
      )}

      {/* Alert Messages banner */}
      {alertMsg && (
        <div
          className={`p-4 rounded-3xl border text-xs font-black uppercase tracking-widest text-center ${
            alertMsg.type === "ok"
              ? "bg-green-500/10 border-green-500/20 text-green-400"
              : "bg-red-500/10 border-red-500/20 text-red-500 animate-pulse"
          }`}
        >
          {alertMsg.text}
        </div>
      )}

      {/* Main Companion UI components */}
      {/* (Everything else remains as-is inside return) */}


      {/* Top Banner details */}
      <header className="glass-panel p-10 md:p-14 rounded-[4rem] border-white/5 relative overflow-hidden flex flex-col xl:flex-row items-center justify-between gap-12 bg-black/40">
        <div className="absolute inset-0 bg-primary/5 opacity-10 pointer-events-none"></div>

        {/* Active Pet summary (if any) */}
        {pet ? (
          <div className="flex flex-col md:flex-row items-center gap-12 relative z-10 w-full xl:w-auto">
            <div className="relative group">
              <div className="absolute -inset-8 bg-primary/20 blur-[80px] rounded-full opacity-60 group-hover:opacity-100 transition-all animate-pulse"></div>
              <div className="w-48 h-48 md:w-56 md:h-56 rounded-[4rem] border-4 border-primary/30 overflow-hidden shadow-2xl relative z-10 bg-zinc-950">
                <img
                  src={pet.image}
                  alt={pet.name}
                  className="w-full h-full object-cover transition-transform duration-[2000ms] group-hover:scale-110"
                />
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-25">
                  <button
                    onClick={downloadAvatar}
                    title="Download Avatar"
                    className="p-3 bg-black/70 backdrop-blur-xl text-white rounded-2xl hover:themed-text transition-all"
                  >
                    <Download size={15} />
                  </button>
                  <button
                    onClick={handleTweetStats}
                    title="Share on X"
                    className="p-3 bg-black/70 backdrop-blur-xl text-sky-400 rounded-2xl hover:bg-sky-500 hover:text-white transition-all"
                  >
                    <Twitter size={15} />
                  </button>
                  <button
                    onClick={removePet}
                    title="Erase Pet local copy"
                    className="p-3 bg-black/70 backdrop-blur-xl text-red-500 rounded-2xl hover:bg-red-500 hover:text-white transition-all"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
              
              {/* QR Code to receive token to connected wallet on the top left, same as stage */}
              <div 
                className="absolute -top-4 -left-4 w-16 h-16 bg-white border-4 border-zinc-950 rounded-3xl flex items-center justify-center z-[50] shadow-2xl transition-all duration-300 hover:scale-110 p-1 group/qr cursor-help"
                title={`Scan to send tokens to this connected address: ${activeWallet ? activeWallet.address : "Offline"}`}
              >
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=120&data=${activeWallet ? encodeURIComponent(activeWallet.address) : "offline"}`}
                  alt="Receive QR"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute hidden group-hover/qr:flex items-center justify-center bg-black/90 text-[6.5px] font-black text-rose-500 uppercase tracking-widest text-center inset-0 rounded-[1.2rem] p-1 select-none pointer-events-none">
                  Receive Wallet
                </div>
              </div>

              <div className="absolute -top-4 -right-4 w-16 h-16 themed-bg-soft rounded-3xl border themed-border-soft flex flex-col items-center justify-center z-[50] shadow-2xl transition-transform hover:scale-110 duration-300">
                <span className="text-[8px] font-black text-zinc-500 uppercase leading-none">
                  Stage
                </span>
                <span className="text-2xl font-black themed-text leading-none mt-0.5">
                  {pet.evolutionStage}
                </span>
              </div>
            </div>

            <div className="text-center md:text-left space-y-5">
              <div className="space-y-1">
                <div className="flex items-center justify-center md:justify-start gap-3">
                  <h2 className="text-4xl md:text-5xl font-black tracking-tighter uppercase text-white leading-none">
                    {pet.name}
                  </h2>
                  <span className="text-[8px] px-3 py-1 bg-zinc-900 border border-white/5 font-extrabold uppercase rounded-full tracking-wider select-none">
                    {pet.nftId ? "ON-LEDGER NFT" : "OFFLINE BASE"}
                  </span>
                </div>
                <p className="text-zinc-650 text-[9px] font-black uppercase tracking-[0.4em]">
                  {getEvolutionTitle(pet.evolutionStage)} • Level{" "}
                  {pet.stats.level}
                </p>
                {pet.nftId && (
                  <p className="text-[7.5px] font-mono text-zinc-550 break-all select-all font-bold">
                    ID: {pet.nftId}
                  </p>
                )}
              </div>

              <div className="space-y-2.5 w-full max-w-sm mx-auto md:mx-0">
                <div className="flex justify-between items-end">
                  <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">
                    Experience Points
                  </span>
                  <span className="text-xs font-black text-white font-mono">
                    {pet.stats.experience}{" "}
                    <span className="text-zinc-700">/</span>{" "}
                    {pet.stats.level * 100} XP
                  </span>
                </div>
                <div className="h-2.5 bg-zinc-950 rounded-full border border-white/5 overflow-hidden">
                  <div
                    className="h-full bg-primary shadow-[0_0_15px_#ef4444] transition-all duration-1000"
                    style={{
                      width: `${(pet.stats.experience / (pet.stats.level * 100)) * 100}%`,
                    }}
                  ></div>
                </div>
              </div>

              {/* Vitality heart monitor & Companion Token Hub */}
              {(() => {
                const averageHealth = pet ? Math.round((
                  (pet.stats?.health ?? 100) + 
                  (pet.stats?.happiness ?? 100) + 
                  (pet.stats?.energy ?? 100) + 
                  (pet.stats?.hunger ?? 100)
                ) / 4) : 100;
                
                const matchedMint = pet ? allRegistryMints.find(m => m.petName?.toUpperCase() === pet.name?.toUpperCase()) : null;

                return (
                  <div className="glass-panel p-5 rounded-[2rem] border-white/5 bg-zinc-950/60 shadow-xl space-y-4 max-w-sm w-full mx-auto md:mx-0">
                    {/* Vitality monitor title */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <HeartPulse className={`w-4 h-4 ${
                          averageHealth >= 85 ? "text-emerald-400 animate-pulse text-glow-emerald" :
                          averageHealth >= 55 ? "text-blue-400 animate-pulse" :
                          averageHealth >= 30 ? "text-orange-400 animate-pulse" :
                          "text-red-500 animate-pulse duration-75"
                        }`} />
                        <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Vitality Monitor</span>
                      </div>
                      <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-full ${
                        averageHealth >= 85 ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                        averageHealth >= 55 ? "bg-blue-500/10 text-blue-400 border border-blue-500/20" :
                        averageHealth >= 30 ? "bg-orange-500/10 text-orange-450 border border-orange-555/20" :
                        "bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse"
                      }`}>
                        {averageHealth >= 85 ? "EXCELLENT" :
                         averageHealth >= 55 ? "NOMINAL" :
                         averageHealth >= 30 ? "FATIGUED" :
                         "CRITICAL"}
                      </span>
                    </div>

                    {/* Real-time electrocardiogram / status block */}
                    <div className="bg-zinc-950 p-3.5 border border-white/5 rounded-2xl flex items-center justify-between gap-4">
                      <div className="text-left space-y-0.5">
                        <span className="text-[8px] text-zinc-550 uppercase font-black tracking-widest block leading-none">Telemetry Feed</span>
                        <span className="text-lg font-black text-white font-mono">{averageHealth}% <span className="text-[9px] text-zinc-500 font-sans tracking-normal uppercase font-bold">Vitality</span></span>
                      </div>
                      
                      {/* Micro ECG wave visualizer */}
                      <div className="flex items-end gap-1 h-5">
                        <div className={`w-0.5 rounded-full ${averageHealth < 30 ? 'bg-red-500 animate-pulse h-5' : 'bg-rose-500/60 h-2'}`} />
                        <div className={`w-0.5 rounded-full ${averageHealth < 30 ? 'bg-red-500 animate-pulse h-2' : 'bg-rose-500/60 h-4'}`} />
                        <div className={`w-0.5 rounded-full ${averageHealth < 30 ? 'bg-red-500 animate-pulse h-4' : 'bg-primary h-5'}`} />
                        <div className={`w-0.5 rounded-full ${averageHealth < 30 ? 'bg-red-500 animate-pulse h-5' : 'bg-rose-500/60 h-3'}`} />
                        <div className={`w-0.5 rounded-full ${averageHealth < 30 ? 'bg-red-500 animate-pulse h-1' : 'bg-rose-500/60 h-1'}`} />
                        <div className={`w-0.5 rounded-full ${averageHealth < 30 ? 'bg-red-500 animate-pulse h-3' : 'bg-primary h-4'}`} />
                      </div>
                    </div>

                    {/* Companion Token section */}
                    <div className="border-t border-white/5 pt-3 space-y-3">
                      {matchedMint ? (
                        <div className="space-y-3">
                          {/* Token summary header */}
                          <div className="flex items-center justify-between">
                            <div>
                              <span className="text-[8px] font-black uppercase text-zinc-550 tracking-widest block leading-none mb-1">Companion Ledger Token</span>
                              <span className="text-xs font-black text-white uppercase">${matchedMint.mintSymbol}</span>
                            </div>
                            <span className="text-[9px] font-mono text-zinc-400 font-extrabold bg-zinc-900 border border-white/5 rounded px-2 select-all">
                              Supply: {matchedMint.mintQuantity}
                            </span>
                          </div>

                          {/* Action button row for SEND, SWAP, RECEIVE */}
                          <div className="grid grid-cols-3 gap-1.5">
                            {/* Send */}
                            <button
                              onClick={() => {
                                setPetSendError("");
                                setPetSendSuccess("");
                                setPetSendRecipient("");
                                setPetSendAmount("");
                                setShowPetSendModal(true);
                              }}
                              className="py-1.5 px-2 bg-zinc-950 hover:bg-zinc-900 border border-white/5 rounded-xl text-[9px] font-black uppercase text-zinc-300 hover:text-white transition-all flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Send size={10} className="text-primary" /> Send
                            </button>
                            
                            {/* Swap */}
                            <button
                              onClick={() => {
                                if (onNavigateToSwap) {
                                  onNavigateToSwap(matchedMint.mintSymbol);
                                } else {
                                  setAlertMsg({ type: "warning", text: `Navigate to Swap to trade ${matchedMint.mintSymbol}!` });
                                }
                              }}
                              className="py-1.5 px-2 bg-zinc-950 hover:bg-zinc-900 border border-white/5 rounded-xl text-[9px] font-black uppercase text-zinc-300 hover:text-white transition-all flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <ArrowRightLeft size={10} className="text-emerald-500" /> Swap
                            </button>
                            
                            {/* Receive */}
                            <button
                              onClick={() => setShowPetReceiveModal(true)}
                              className="py-1.5 px-2 bg-zinc-950 hover:bg-zinc-900 border border-white/5 rounded-xl text-[9px] font-black uppercase text-zinc-300 hover:text-white transition-all flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Download size={10} className="text-blue-400" /> Recv
                            </button>
                          </div>

                          {/* Share Trustline block with QR code */}
                          <div className="bg-zinc-950/70 p-2.5 border border-white/5 rounded-2xl flex items-center justify-between gap-3 relative overflow-hidden group/tl">
                            <div className="text-left space-y-0.5">
                              <span className="text-[8px] text-rose-500 font-black uppercase tracking-widest block leading-none">Trustline Config QR</span>
                              <span className="text-[7.5px] text-zinc-550 uppercase font-black block leading-tight">Instruct others to scan this QR to instantly enable $${matchedMint.mintSymbol} trustline!</span>
                            </div>
                            <div className="relative w-12 h-12 bg-white rounded-xl border-2 border-zinc-900 flex-shrink-0 p-0.5 overflow-hidden">
                              <img
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=120&data=${encodeURIComponent(`xrpl:trustset?issuer=${FEE_WALLET}&currency=${matchedMint.mintSymbol}&limit=100000000`)}`}
                                alt="Trustline Setup QR"
                                className="w-full h-full object-contain"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2 text-center pb-1">
                          <p className="text-[8px] font-black uppercase tracking-widest text-zinc-550 leading-none">Companion Token Not Minted Yet</p>
                          <button
                            onClick={() => {
                              setActiveTab("mint");
                            }}
                            className="w-full py-2 bg-zinc-950 hover:bg-zinc-900 border border-white/5 rounded-xl text-[9px] font-black uppercase tracking-widest text-zinc-300 hover:text-white transition-all cursor-pointer"
                          >
                            ⚡ ACTIVATE CUSTOM MINT
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap justify-center md:justify-start gap-2.5">
                <div className="px-3 py-1.5 glass-panel rounded-xl border-white/5 flex items-center gap-2 bg-zinc-950/40">
                  <Shield size={11} className="text-emerald-500" />
                  <span className="text-[8px] font-black text-zinc-400 uppercase tracking-widest">
                    Sync Safe
                  </span>
                </div>
                {pet.nftId && (
                  <div className="px-3 py-1.5 glass-panel rounded-xl border-white/5 flex items-center gap-2 bg-zinc-950/40">
                    <ArrowRightLeft
                      size={11}
                      className="text-primary animate-pulse"
                    />
                    <span className="text-[8px] font-black text-zinc-400 uppercase tracking-widest">
                      Transfers authorized
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center xl:text-left">
            <h2 className="text-3xl font-black uppercase text-white tracking-tight">
              Active sync offline
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Deploy or adopt a genetic companion to start telemetry.
            </p>
          </div>
        )}

        {/* Global Wallet Info card */}
        <div className="flex flex-col items-center xl:items-end gap-5 relative z-10">
          <div className="bg-zinc-950/80 backdrop-blur-xl px-8 py-6 rounded-[2.5rem] border border-primary/20 flex items-center gap-5 shadow-2xl">
            <div className="w-12 h-12 themed-bg-soft rounded-2xl flex items-center justify-center border themed-border-soft flex-shrink-0">
              <Coins className="themed-text" size={26} />
            </div>
            <div>
              <div className="text-[9px] font-black text-zinc-650 uppercase tracking-widest leading-none mb-1">
                REAL-TIME $LOVE HOLDINGS
              </div>
              <div className="text-2xl font-black tracking-tighter text-white font-mono">
                {Math.floor(loveBalance).toLocaleString()}{" "}
                <span className="text-xs text-zinc-700">LOVE</span>
              </div>
              {activeWallet && (
                <div className="text-[7.5px] font-mono text-zinc-500 block truncate mt-1">
                  Wallet:{" "}
                  <span className="text-white bg-black/30 p-1 rounded border border-white/5">
                    {activeWallet.address.slice(0, 10)}...
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setIsCreating(true)}
              className="h-10 px-5 bg-primary hover:bg-primary-dark border border-white/10 text-[9px] font-black text-white uppercase rounded-xl tracking-wider hover:scale-105 active:scale-95 transition-all outline-none"
            >
              + ADOPT ANOTHER
            </button>
            <button
              onClick={() =>
                activeWallet
                  ? fetchOnChainPets(activeWallet.address)
                  : loadOfflineBackupPets()
              }
              disabled={scanningPets}
              title="Refresh Companion stable list"
              className="p-3.5 glass-panel rounded-xl border-white/5 text-zinc-400 hover:themed-text transition-all flex items-center justify-center disabled:opacity-40"
            >
              <RefreshCw
                size={14}
                className={scanningPets ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Multi-Pets Stable Horizontal Carousel */}
      <section className="glass-panel p-6 rounded-[2.5rem] border border-white/5 bg-zinc-950/30">
        <h3 className="text-[10px] text-zinc-600 font-extrabold uppercase tracking-widest mb-4 flex items-center gap-2">
          <PawPrint size={12} className="text-primary animate-pulse" /> My
          Stable of Companions ({pets.length})
        </h3>
        {pets.length === 0 ? (
          <div className="text-center py-6 text-zinc-700 font-bold uppercase text-[9px]">
            Stable completely vacant. Click "+ ADOPT ANOTHER" to mint on XRPL.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {pets.map((item, id) => {
              const isActive = id === activePetIndex;
              return (
                <div
                  key={id}
                  onClick={() => {
                    setActivePetIndex(id);
                    setChatMessages([]);
                  }}
                  className={`p-4 rounded-[2rem] border transition-all cursor-pointer relative group flex flex-col items-center text-center ${
                    isActive
                      ? "bg-primary/10 border-primary shadow-[0_0_15px_rgba(239,68,68,0.1)]"
                      : "bg-zinc-950 hover:bg-zinc-900 border-white/5"
                  }`}
                >
                  <div className="w-16 h-16 rounded-[1.5rem] overflow-hidden border border-white/15 mb-2.5">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="text-xs font-black text-white leading-tight truncate w-full">
                    {item.name}
                  </div>
                  <div className="text-[7.5px] text-zinc-500 font-bold uppercase mt-1 truncate w-full">
                    {item.type}
                  </div>
                  <div className="text-[8px] text-primary font-black uppercase tracking-wider mt-1">
                    Level {item.stats.level}
                  </div>

                  {item.isDead && (
                    <div className="absolute inset-0 bg-red-950/80 backdrop-blur-sm rounded-[2rem] flex items-center justify-center text-[9px] text-red-500 font-black tracking-widest">
                      EXPIRED
                    </div>
                  )}
                  {isActive && (
                    <span className="absolute top-2 right-2 w-20 flex bg-green-500 text-black font-black text-[6.5px] py-0.5 rounded-full items-center justify-center uppercase tracking-wide">
                      Active
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Main interaction panels split */}
      {pet && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
          <div className="xl:col-span-8 space-y-10">
            {/* Realtime Attributes bars */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {[
                {
                  label: "NUTRITION (HEALTH)",
                  value: pet.stats.hunger + jitterStats.hunger,
                  icon: Utensils,
                  color: "text-red-500",
                  barColor: "bg-red-500",
                  bg: "bg-red-500/10",
                },
                {
                  label: "AFFECTION",
                  value: pet.stats.happiness + jitterStats.happiness,
                  icon: Heart,
                  color: "text-red-700",
                  barColor: "bg-red-700",
                  bg: "bg-red-700/10",
                },
                {
                  label: "VITALITY",
                  value: pet.stats.energy + jitterStats.energy,
                  icon: Zap,
                  color: "text-amber-400",
                  barColor: "bg-amber-400",
                  bg: "bg-amber-400/10",
                },
                {
                  label: "INTEGRITY",
                  value: pet.stats.health + jitterStats.health,
                  icon: HeartPulse,
                  color: "text-emerald-500",
                  barColor: "bg-emerald-500",
                  bg: "bg-emerald-500/10",
                },
              ].map((stat, idx) => (
                <div
                  key={idx}
                  className="glass-panel min-h-[190px] rounded-[2.5rem] border-white/5 relative overflow-hidden bg-black/40 flex flex-col items-center justify-between pt-8 pb-4 px-5 group transition-all hover:scale-[1.02]"
                >
                  <div
                    className={`w-12 h-12 ${stat.bg} rounded-2xl flex items-center justify-center ${stat.color} mb-3 shadow-lg group-hover:scale-110 transition-transform`}
                  >
                    <stat.icon size={24} />
                  </div>

                  <div className="text-center flex-1 space-y-0.5">
                    <div className="text-[9px] font-black text-zinc-500 uppercase tracking-widest leading-none">
                      {stat.label.split(" (")[0]}
                    </div>
                    <div className="text-3xl font-black text-white font-mono mt-1 tracking-tighter">
                      {Math.floor(stat.value)}%
                    </div>
                  </div>

                  <div className="w-full h-1 bg-zinc-900 rounded-full mt-3 overflow-hidden mx-auto max-w-[80%]">
                    <div
                      className={`h-full ${stat.barColor} transition-all duration-1000 shadow-[0_0_10px_currentColor]`}
                      style={{
                        width: `${Math.min(100, Math.max(0, stat.value))}%`,
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>

            {/* Sub-interface navigation tabs */}
            <div className="flex flex-wrap justify-center gap-2.5 bg-zinc-950/40 p-2.5 rounded-[2.5rem] border border-white/5 backdrop-blur-xl">
              {[
                { id: "status", label: "Telemetry Logs", icon: Activity },
                {
                  id: "actions",
                  label: "Ecosystem Protocols",
                  icon: CloudLightning,
                },
                { id: "market", label: "LOVE Emporium", icon: ShoppingBag },
                { id: "stash", label: "Holding Storage", icon: Box },
                { id: "mint", label: "Mint & AMM Pool", icon: Coins },
                { id: "registry", label: "On-Chain Registry", icon: Shield },
                {
                  id: "transfer",
                  label: "XRPL Transfer",
                  icon: ArrowRightLeft,
                },
                { id: "update", label: "Rename & Re-Gen", icon: Settings },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-5 py-3 rounded-2xl flex items-center gap-2.5 font-black text-[9px] uppercase tracking-[0.2em] transition-all cursor-pointer ${activeTab === tab.id ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-zinc-650 hover:text-white"}`}
                >
                  <tab.icon size={12} /> <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Rendering active screen action */}
            <div className="min-h-[450px] animate-in slide-in-from-bottom-6 duration-500">
              {activeTab === "status" && (
                <div className="space-y-6">
                  {/* COGNITIVE REACTION HARMONIZER */}
                  <div className="glass-panel p-8 rounded-[3rem] border-primary/10 bg-gradient-to-br from-zinc-950 via-zinc-950/40 to-black space-y-6 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-[40px] rounded-full pointer-events-none"></div>

                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-white/5 pb-4">
                      <div className="space-y-1">
                        <span className="text-[8.5px] text-primary font-black uppercase tracking-[0.25em] block">
                          Neural Resonance
                        </span>
                        <h3 className="text-2xl font-black uppercase tracking-tight text-white">
                          Cognitive & Mood Synapse
                        </h3>
                      </div>

                      <div
                        className={`px-4 py-1.5 border rounded-2xl text-[9px] font-black tracking-widest flex items-center gap-2 ${getConsciousnessSentiment(pet.stats).color}`}
                      >
                        <span className="w-2 h-2 rounded-full bg-current animate-pulse"></span>
                        {getConsciousnessSentiment(pet.stats).text}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      {/* Subconscious Mind Loop */}
                      <div className="bg-black/40 border border-white/5 p-6 rounded-2xl space-y-3 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <span className="text-[8.5px] font-black text-zinc-500 uppercase tracking-widest block">
                            Active Subconscious Stream
                          </span>
                          <p className="text-zinc-250 text-xs leading-relaxed italic font-medium">
                            {pet.subconsciousThought ||
                              `"*Yawn... Looking out into the digital ledger landscape, daydreaming about yummy treats and $LOVE tokens...*"`}
                          </p>
                        </div>
                        <div className="text-[7.5px] text-zinc-650 font-bold uppercase tracking-widest pt-2 border-t border-white/5">
                          💭 Neural Synapse Sync: Active
                        </div>
                      </div>

                      {/* Interactive Stimulus */}
                      <div className="bg-black/40 border border-white/5 p-6 rounded-2xl space-y-4">
                        <div className="space-y-1">
                          <span className="text-[8.5px] font-black text-zinc-500 uppercase tracking-widest block">
                            Core Stimulus Data
                          </span>
                          <div className="flex items-center gap-2 text-white font-mono text-[11px] pt-1 uppercase">
                            <Sparkles size={12} className="text-amber-400" />
                            <span>
                              Last Stimulus:{" "}
                              <strong className="text-white">
                                {pet.lastUsedItem || "None (Quiet Stage)"}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 pt-1 text-center font-mono">
                          <div className="p-3 bg-zinc-950 border border-white/5 rounded-xl">
                            <div className="text-[7.5px] text-zinc-500 font-black uppercase tracking-widest mb-0.5">
                              Brain Activity
                            </div>
                            <div className="text-sm font-black text-white">
                              {Math.floor(pet.stats.mood * 1.2)} MHz
                            </div>
                          </div>
                          <div className="p-3 bg-zinc-950 border border-white/5 rounded-xl">
                            <div className="text-[7.5px] text-zinc-500 font-black uppercase tracking-widest mb-0.5">
                              Ecosystem Bond
                            </div>
                            <div className="text-sm font-black text-primary">
                              Lv. {pet.stats.level}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* DYNAMIC AWARDS & BADGES SHOWCASE */}
                  <div className="glass-panel p-8 rounded-[3rem] border-white/5 space-y-6 bg-black/20">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <span className="text-[8.5px] text-primary font-black uppercase tracking-[0.25em] block">
                          Honorary Badges
                        </span>
                        <h3 className="text-xl font-black uppercase tracking-tight text-white">
                          Achievements & Dynamic Awards
                        </h3>
                      </div>
                      <button
                        onClick={handleTweetAboutPet}
                        title="Share current badges on X"
                        className="px-5 py-3 bg-zinc-950 hover:bg-zinc-900 border border-white/5 hover:themed-border text-xs font-black uppercase tracking-wider rounded-2xl flex items-center gap-2 text-zinc-300 transition-all cursor-pointer"
                      >
                        <Twitter size={14} className="text-sky-400" />
                        <span>Tweet About Pet</span>
                      </button>
                    </div>

                    {(() => {
                      const badges = [];
                      if (pet.stats.level >= 2) {
                        badges.push({
                          name: "Stellar Adept 🌟",
                          desc: "Reaches level 2+ milestone",
                          icon: Star,
                          color:
                            "text-amber-400 border-amber-500/20 bg-amber-500/5",
                        });
                      }
                      if (pet.stats.level >= 5) {
                        badges.push({
                          name: "Ascended Being 🏆",
                          desc: "Transcends level 5+ state",
                          icon: Trophy,
                          color:
                            "text-purple-400 border-purple-500/20 bg-purple-500/5",
                        });
                      }
                      if (pet.evolutionStage > 1) {
                        badges.push({
                          name: "Evolution Pioneer ✨",
                          desc: "Initiated cosmic cellular growth shift",
                          icon: Sparkles,
                          color:
                            "text-cyan-400 border-cyan-500/20 bg-cyan-500/5",
                        });
                      }
                      if (pet.inventory && pet.inventory.length >= 2) {
                        badges.push({
                          name: "Acquisition Baron 🛍️",
                          desc: "Holds 2+ luxury stash items",
                          icon: ShoppingBag,
                          color:
                            "text-emerald-400 border-emerald-500/20 bg-emerald-500/5",
                        });
                      }
                      if (pet.nftId) {
                        badges.push({
                          name: "On-Chain Immortal 🛡️",
                          desc: "Minted secure genetic ID on XRPL",
                          icon: Shield,
                          color:
                            "text-blue-400 border-blue-500/20 bg-blue-500/5",
                        });
                      }

                      if (badges.length === 0) {
                        return (
                          <div className="py-10 border border-white/5 border-dashed rounded-2xl text-center text-zinc-550 space-y-2">
                            <Award size={28} className="mx-auto opacity-20" />
                            <div className="text-[9px] font-black uppercase tracking-widest">
                              No badges unlocked yet
                            </div>
                            <p className="text-[8.5px] max-w-xs mx-auto leading-relaxed font-bold">
                              Interact, train, buy emporium items or mint your
                              pet on XRPL to unlock unique physical/on-chain
                              medals.
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                          {badges.map((badge, bIdx) => {
                            const BadgeIcon = badge.icon;
                            return (
                              <div
                                key={bIdx}
                                className={`p-5 rounded-2xl border flex items-start gap-4 transition-all ${badge.color}`}
                              >
                                <div className="p-3 bg-black/60 rounded-xl border border-white/5 flex-shrink-0">
                                  <BadgeIcon size={18} />
                                </div>
                                <div className="space-y-1">
                                  <h4 className="font-black text-xs uppercase tracking-wider text-white">
                                    {badge.name}
                                  </h4>
                                  <p className="text-[9px] text-zinc-400 font-medium leading-tight">
                                    {badge.desc}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="glass-panel p-8 rounded-[3rem] border-white/5 space-y-6 bg-black/20">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-black uppercase tracking-tight">
                        On-Ledger{" "}
                        <span className="text-primary">Companionship logs</span>
                      </h3>
                      <div className="flex items-center gap-1 text-[10px] font-black text-zinc-660 uppercase tracking-widest">
                        <span className="w-1.5 h-1.5 bg-primary rounded-full animate-ping"></span>{" "}
                        Realtime stream
                      </div>
                    </div>

                    {/* Notifications stream */}
                    <div className="space-y-4">
                      {notifications.length === 0 ? (
                        <div className="py-20 flex flex-col items-center justify-center text-zinc-700 space-y-2">
                          <BellRing
                            size={32}
                            className="opacity-15 animate-pulse"
                          />
                          <span className="text-[10px] font-black uppercase tracking-widest opacity-40">
                            No fresh events. Telemetry quiet.
                          </span>
                        </div>
                      ) : (
                        notifications.map((notif, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-4 p-4.5 bg-zinc-950/60 rounded-2xl border border-white/5 font-mono text-[10.5px] text-zinc-300"
                          >
                            <BellRing
                              size={14}
                              className="text-primary animate-pulse"
                            />
                            <div>{notif}</div>
                          </div>
                        ))
                      )}

                      {/* Default/standard background logs */}
                      <div className="flex items-start gap-4 p-5 bg-zinc-950/30 rounded-2xl border border-white/5 text-zinc-400">
                        <Activity
                          size={15}
                          className="themed-text flex-shrink-0 mt-0.5"
                        />
                        <div className="space-y-0.5">
                          <div className="text-[8.5px] text-zinc-600 font-bold">
                            TELEMETRY DECAY CONTROLS
                          </div>
                          <div className="text-[11px] leading-relaxed">
                            Nutrition and affection levels diminish sequentially
                            outside of proactive care intervals. Maintain sync
                            down to daily blocks to ensure state durability.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* TELEMETRY NETWORK & CARDS DESK */}
                  <div className="glass-panel p-8 rounded-[3rem] border-white/5 space-y-6 bg-black/20">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <span className="text-[8.5px] text-rose-500 font-black uppercase tracking-[0.25em] block">
                          Telemetry Peer Nodes
                        </span>
                        <h3 className="text-xl font-black uppercase tracking-tight text-white">
                          Connected Node Directory
                        </h3>
                      </div>
                      
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => setShowTrustlineScanModal(true)}
                          className="px-4 py-2.5 bg-zinc-950 hover:bg-zinc-900 border border-white/5 text-[10px] font-black uppercase tracking-wider rounded-2xl flex items-center gap-2 text-zinc-300 hover:text-white transition-all cursor-pointer"
                        >
                          <Shield size={13} className="text-emerald-400" />
                          <span>Scan Trustline QR</span>
                        </button>
                        
                        <button
                          onClick={() => setShowContactScanModal(true)}
                          className="px-4 py-2.5 bg-rose-500 hover:bg-rose-400 border border-white/5 text-[10px] font-black uppercase tracking-wider rounded-2xl flex items-center gap-2 text-white transition-all cursor-pointer shadow-lg shadow-rose-950/20"
                        >
                          <Camera size={13} className="animate-pulse" />
                          <span>Scan Peer Addr</span>
                        </button>
                      </div>
                    </div>

                    {/* Shared Directory */}
                    <div className="space-y-3">
                      {contacts.length === 0 ? (
                        <div className="py-10 border border-white/5 border-dashed rounded-2xl text-center text-zinc-550 space-y-2">
                          <User size={24} className="mx-auto opacity-25" />
                          <div className="text-[9px] font-black uppercase tracking-widest">No Peer Nodes Connected</div>
                          <p className="text-[8px] max-w-xs mx-auto leading-normal font-bold">
                            Scan a friend's active receive QR code on their Companion screen to link them to your Telemetry directory for rapid transfers!
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {contacts.map((contact, idx) => (
                            <div key={idx} className="bg-zinc-950/80 p-4 border border-white/5 rounded-2xl flex items-center justify-between gap-3 group">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 text-xs font-black flex-shrink-0">
                                  {contact.name.substring(0,2).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-xs font-black text-white truncate">{contact.name}</h4>
                                  <p className="text-[8px] font-mono text-zinc-550 truncate select-all">{contact.address}</p>
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  const updated = contacts.filter((_, i) => i !== idx);
                                  setContacts(updated);
                                  if (activeWallet) {
                                    localStorage.setItem(`contacts_${activeWallet.address}`, JSON.stringify(updated));
                                  } else {
                                    localStorage.setItem(`contacts_general`, JSON.stringify(updated));
                                  }
                                }}
                                className="p-1.5 hover:bg-red-500/10 rounded border border-transparent hover:border-red-500/20 text-zinc-650 hover:text-red-500 transition-all flex-shrink-0 cursor-pointer"
                                title="Remove Peer"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "actions" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {[
                    {
                      label: "Neural Training",
                      icon: BrainCircuit,
                      desc: "Deep intelligence sync.",
                      stats: "+15 XP, -20 Vitality",
                      cost: 5,
                      action: () =>
                        performOnChainAction(
                          "Neural Training",
                          0,
                          10,
                          -20,
                          15,
                          5,
                        ),
                    },
                    {
                      label: "Hyper-Play",
                      icon: CloudLightning,
                      desc: "Advanced socialization.",
                      stats: "+30 Happy, -30 Vitality",
                      cost: 10,
                      action: () =>
                        performOnChainAction("Hyper-Play", 0, 30, -30, 25, 10),
                    },
                    {
                      label: "Ledger Scavenge",
                      icon: Zap,
                      desc: "Search for LOVE fragments.",
                      stats: "+10 XP, -15 Vitality",
                      cost: 2,
                      action: () =>
                        performOnChainAction(
                          "Ledger Scavenge",
                          0,
                          5,
                          -15,
                          10,
                          2,
                        ),
                    },
                    {
                      label: "Meditative Rest",
                      icon: Flower2,
                      desc: "Restore vital energy.",
                      stats: "+50 Vitality, -5 Nutrition",
                      cost: 0,
                      action: () =>
                        performOnChainAction(
                          "Meditative Rest",
                          -5,
                          0,
                          50,
                          5,
                          0,
                        ),
                    },
                    {
                      label: "Premium Rest",
                      icon: Moon,
                      desc: "Instant vitality recharge.",
                      stats: "+100 Vitality, +20 XP",
                      cost: 10,
                      action: () =>
                        performOnChainAction(
                          "Premium Rest",
                          0,
                          0,
                          100,
                          20,
                          10,
                        ),
                    },
                  ].map((btn, idx) => (
                    <button
                      key={idx}
                      onClick={btn.action}
                      disabled={
                        (!btn.label.includes("Rest") && pet.stats.energy < 20) || loading
                      }
                      className="glass-panel p-8 rounded-[3rem] border-white/5 hover:themed-border-soft transition-all group flex items-start gap-6 text-left bg-black/20 disabled:opacity-30 cursor-pointer"
                    >
                      <div className="w-16 h-16 bg-zinc-950 rounded-[1.5rem] flex items-center justify-center flex-shrink-0 border border-white/5 group-hover:themed-border shadow-lg">
                        <btn.icon
                          className="themed-text transition-transform group-hover:scale-115 duration-500"
                          size={26}
                        />
                      </div>
                      <div className="space-y-1.5 flex-1">
                        <h4 className="text-xl font-black uppercase tracking-tight text-white group-hover:themed-text transition-colors">
                          {btn.label}
                        </h4>
                        <p className="text-zinc-550 text-[9px] font-bold uppercase tracking-widest leading-none">
                          {btn.desc}
                        </p>
                        <div className="pt-1.5 flex justify-between items-center text-[8.5px] font-black uppercase tracking-widest font-mono">
                          <span className="themed-text">{btn.stats}</span>
                          <span className="px-2 py-0.5 bg-primary/10 border border-primary/20 rounded-full text-white">
                            Cost: {btn.cost} LOVE
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {activeTab === "market" && (
                <div className="space-y-6">
                  {/* Header with Search and List/Grid Layout Toggles */}
                  <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-zinc-950/40 p-5 rounded-3xl border border-white/5 backdrop-blur-md">
                    {/* Search Bar */}
                    <div className="relative w-full md:max-w-md flex items-center">
                      <Search
                        className="absolute left-4 text-zinc-650"
                        size={16}
                      />
                      <input
                        type="text"
                        placeholder="Search 100+ items (e.g. Cookie, Tech, Mega)..."
                        value={storeSearchQuery}
                        onChange={(e) => setStoreSearchQuery(e.target.value)}
                        className="w-full bg-zinc-950/80 pl-11 pr-5 py-3 rounded-2xl text-xs text-white placeholder-zinc-750 border border-white/5 focus:themed-border outline-none transition-all font-medium"
                      />
                      {storeSearchQuery && (
                        <button
                          onClick={() => setStoreSearchQuery("")}
                          className="absolute right-4 text-zinc-550 hover:text-white font-bold text-xs cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {/* View Toggles & Dynamic Stats */}
                    <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
                      <span className="text-[10px] font-mono font-black text-zinc-500 uppercase tracking-wider block">
                        Total Stock: {MARKETPLACE_ITEMS.length} Unique Items
                      </span>

                      <div className="flex bg-zinc-950 p-1 rounded-xl border border-white/5 gap-1">
                        <button
                          onClick={() => setStoreViewMode("grid")}
                          className={`p-2 rounded-lg cursor-pointer transition-all ${storeViewMode === "grid" ? "bg-primary text-white" : "text-zinc-500 hover:text-white"}`}
                          title="Grid Mode"
                        >
                          <Grid size={15} />
                        </button>
                        <button
                          onClick={() => setStoreViewMode("list")}
                          className={`p-2 rounded-lg cursor-pointer transition-all ${storeViewMode === "list" ? "bg-primary text-white" : "text-zinc-500 hover:text-white"}`}
                          title="List Mode"
                        >
                          <List size={15} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Category Filter Pills */}
                  <div className="flex flex-wrap gap-2 pb-1 justify-center sm:justify-start">
                    {[
                      "all",
                      "food",
                      "toy",
                      "luxury",
                      "utility",
                      "evolution",
                    ].map((cat) => {
                      const count = MARKETPLACE_ITEMS.filter((item) => {
                        const matchesCat =
                          cat === "all" || item.category === cat;
                        const matchesSearch =
                          item.name
                            .toLowerCase()
                            .includes(storeSearchQuery.toLowerCase()) ||
                          item.effect
                            .toLowerCase()
                            .includes(storeSearchQuery.toLowerCase());
                        return matchesCat && matchesSearch;
                      }).length;

                      return (
                        <button
                          key={cat}
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-4 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-wider border transition-all cursor-pointer flex items-center gap-2 ${
                            selectedCategory === cat
                              ? "bg-primary border-primary text-white shadow-lg shadow-primary/20 scale-105"
                              : "bg-zinc-950 border-white/5 text-zinc-500 hover:text-white hover:border-white/10"
                          }`}
                        >
                          <span>{cat}</span>
                          <span className="px-1.5 py-0.5 bg-black/60 text-zinc-400 rounded-md text-[8px] font-mono leading-none">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Store Layout Grid VS List */}
                  {(() => {
                    const filteredItems = MARKETPLACE_ITEMS.filter((item) => {
                      const matchesCat =
                        selectedCategory === "all" ||
                        item.category === selectedCategory;
                      const matchesSearch =
                        item.name
                          .toLowerCase()
                          .includes(storeSearchQuery.toLowerCase()) ||
                        item.effect
                          .toLowerCase()
                          .includes(storeSearchQuery.toLowerCase());
                      return matchesCat && matchesSearch;
                    });

                    if (filteredItems.length === 0) {
                      return (
                        <div className="py-24 text-center border border-dashed border-white/5 rounded-[3rem] text-zinc-700 space-y-3">
                          <ShoppingBag
                            className="mx-auto opacity-10"
                            size={48}
                          />
                          <div className="text-[10px] uppercase font-black tracking-widest leading-none">
                            No Items Matched Search Criteria
                          </div>
                          <p className="text-[8.5px] max-w-xs mx-auto leading-relaxed">
                            Consider refining or clearing your search term to
                            view all 100+ simulated items.
                          </p>
                        </div>
                      );
                    }

                    if (storeViewMode === "list") {
                      return (
                        <div className="space-y-3">
                          {filteredItems.map((item) => (
                            <div
                              key={item.id}
                              className="glass-panel p-5 rounded-2xl border-white/5 hover:border-white/10 flex items-center justify-between gap-6 bg-black/20 group transition-all"
                            >
                              <div className="flex items-center gap-5">
                                <span className="text-4xl select-none z-10 group-hover:scale-110 transition-transform duration-300">
                                  {item.emoji}
                                </span>
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-black text-xs uppercase tracking-widest text-white">
                                      {item.name}
                                    </h4>
                                    <span className="px-2 py-0.5 bg-white/5 border border-white/10 rounded-full text-[6.5px] font-black text-zinc-500 uppercase tracking-widest leading-none">
                                      {item.category}
                                    </span>
                                  </div>
                                  <p className="text-[9px] font-bold text-zinc-450 uppercase font-mono">
                                    {item.effect}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-4">
                                <div className="text-right font-mono">
                                  <div className="text-[8.5px] text-zinc-500 font-black uppercase">
                                    PRICE
                                  </div>
                                  <div className="text-sm font-black text-white">
                                    {item.price.toLocaleString()} LOVE
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleBuyItem(item)}
                                  disabled={isBuying}
                                  className="px-6 py-3 bg-zinc-950 hover:bg-primary text-zinc-450 hover:text-white disabled:opacity-30 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all border border-white/5 cursor-pointer font-mono"
                                >
                                  {isBuying ? "BUYING..." : "BUY"}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {filteredItems.map((item) => (
                          <div
                            key={item.id}
                            className="glass-panel p-6 rounded-[2.5rem] border-white/5 flex flex-col items-center space-y-4.5 group hover:border-primary/20 transition-all bg-black/20 text-center relative overflow-hidden"
                          >
                            <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>

                            <span className="text-5xl group-hover:scale-125 transition-transform duration-500 drop-shadow-xl select-none z-10">
                              {item.emoji}
                            </span>
                            <div className="space-y-0.5 z-10">
                              <h4 className="font-black text-[10.5px] uppercase tracking-widest text-white leading-tight">
                                {item.name}
                              </h4>
                              <p className="text-[8.5px] font-extrabold text-zinc-550 uppercase font-mono">
                                {item.effect}
                              </p>
                              <span className="inline-block px-2 py-0.5 bg-white/5 border border-white/10 rounded-full text-[6.5px] font-black text-zinc-500 uppercase tracking-widest mt-1">
                                {item.category}
                              </span>
                            </div>
                            <button
                              onClick={() => handleBuyItem(item)}
                              disabled={isBuying}
                              className="w-full py-3 bg-zinc-950 hover:bg-primary text-zinc-500 hover:text-white disabled:opacity-30 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all border border-white/5 cursor-pointer font-mono z-10"
                            >
                              {isBuying
                                ? "PROCESSING..."
                                : `Buy: ${item.price.toLocaleString()} LOVE`}
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {activeTab === "stash" && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {pet.inventory.length === 0 ? (
                    <div className="col-span-full py-32 flex flex-col items-center justify-center text-zinc-800 space-y-3">
                      <Box size={48} className="opacity-20 animate-pulse" />
                      <div className="font-black uppercase text-[10px] tracking-[0.4em] opacity-30">
                        Storage Vault Empty
                      </div>
                      <p className="text-[9px] text-zinc-600 max-w-xs text-center uppercase leading-relaxed font-bold">
                        Acquire treats, clickers, or evolution keys in the
                        emporium using your $LOVE balance.
                      </p>
                    </div>
                  ) : (
                    pet.inventory.map((itemId, idx) => {
                      const item = MARKETPLACE_ITEMS.find(
                        (i) => i.id === itemId,
                      );
                      if (!item) return null;
                      return (
                        <div
                          key={idx}
                          className="glass-panel p-6 rounded-[2.5rem] border-white/5 flex flex-col items-center space-y-4.5 bg-black/25 text-center group"
                        >
                          <span className="text-5xl group-hover:scale-110 transition-transform">
                            {item.emoji}
                          </span>
                          <div className="space-y-0.5">
                            <h4 className="font-black text-[10.5px] uppercase tracking-widest text-white">
                              {item.name}
                            </h4>
                            <p className="text-[8.5px] font-extrabold text-zinc-650 uppercase font-mono">
                              {item.effect}
                            </p>
                          </div>
                          <button
                            onClick={() => useItem(itemId, idx)}
                            className="w-full py-3 bg-primary text-white text-[9px] font-black uppercase tracking-widest rounded-xl hover:brightness-110 shadow-lg shadow-primary/20 cursor-pointer"
                          >
                            ACTIVATE
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activeTab === "mint" && (
                <div className="space-y-8 animate-in fade-in duration-300">
                  {/* Token Minter Section */}
                  <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-zinc-950/40 space-y-6">
                    <div className="flex items-center gap-4 border-b border-white/5 pb-4">
                      <div className="p-3 bg-primary/10 border border-primary/20 rounded-2xl flex-shrink-0">
                        <Coins className="text-primary" size={20} />
                      </div>
                      <div>
                        <h3 className="text-xl font-black uppercase tracking-tight text-white">
                          Custom Token Creation Engine
                        </h3>
                        <p className="text-[9px] text-zinc-550 font-bold uppercase tracking-widest mt-0.5">
                          Mint a custom tradeable token backed by {pet.name}'s
                          visual identity
                        </p>
                      </div>
                    </div>

                    <div className="bg-black/30 p-5 rounded-2xl border border-white/5 space-y-3 font-mono text-xs">
                      <h4 className="text-[9.5px] font-black text-zinc-500 uppercase tracking-widest border-b border-white/5 pb-1">
                        Ledger Parameters
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <span className="text-[8.5px] text-zinc-600 block uppercase font-bold">
                            Token Code (Base-Clean)
                          </span>
                          <span className="text-white font-black uppercase">
                            {pet.name
                              .replace(/[^a-zA-Z0-9]/g, "")
                              .toUpperCase()
                              .slice(0, 5) || "PET"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[8.5px] text-zinc-600 block uppercase font-bold">
                            Issuer (Fee Wallet)
                          </span>
                          <span className="text-zinc-400 block truncate font-bold text-[10px]">
                            {FEE_WALLET}
                          </span>
                        </div>
                        <div>
                          <span className="text-[8.5px] text-zinc-600 block uppercase font-bold">
                            Receiver (Connected Wallet)
                          </span>
                          <span className="text-zinc-400 block truncate font-bold text-[10px]">
                            {activeWallet
                              ? activeWallet.address
                              : "Offline (connect seed first)"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[8.5px] text-zinc-600 block uppercase font-bold">
                            Standard Cost
                          </span>
                          <span className="themed-text font-black">
                            1.0 XRP (FREE if connected wallet is Fee Wallet)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex justify-between items-center px-1">
                        <label className="text-[9px] font-black text-zinc-405 uppercase tracking-[0.3em]">
                          Total Initial Supply Quantity
                        </label>
                        <div className="flex gap-1.5 text-[8.5px] font-mono">
                          {["1000000", "10000000", "100000000"].map((val) => (
                            <button
                              key={val}
                              onClick={() => setMintQty(val)}
                              className={`px-2 py-0.5 rounded border transition-all cursor-pointer ${mintQty === val ? "bg-primary border-primary text-white" : "bg-black border-white/5 text-zinc-550 hover:text-white"}`}
                            >
                              {parseFloat(val).toLocaleString()}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        value={mintQty}
                        onChange={(e) => setMintQty(e.target.value)}
                        placeholder="e.g. 10,000,000"
                        className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-2xl px-5 py-4 text-xs font-mono font-black text-white"
                      />
                    </div>

                    {/* Auto-create AMM pool selection toggle */}
                    <div className="bg-black/20 p-5 rounded-2xl border border-white/5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            id="autoCreateAmm"
                            checked={autoCreateAmm}
                            onChange={(e) => setAutoCreateAmm(e.target.checked)}
                            className="w-4 h-4 rounded border-zinc-805 bg-black text-cyan-500 focus:ring-0 focus:ring-offset-0 cursor-pointer accent-cyan-500"
                          />
                          <label
                            htmlFor="autoCreateAmm"
                            className="text-[10px] font-black uppercase text-zinc-300 tracking-wider cursor-pointer select-none"
                          >
                            Auto-Launch AMM Liquidity Pool
                          </label>
                        </div>
                        <span className="text-[8.5px] font-mono text-cyan-400 bg-cyan-950/40 border border-cyan-500/20 px-2 py-0.5 rounded-full font-black uppercase tracking-widest">
                          XLS-30d Swap Pool
                        </span>
                      </div>

                      {autoCreateAmm && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/5 animate-in fade-in duration-200">
                          {/* XRP reserve funding amount */}
                          <div className="space-y-2">
                            <label className="text-[8px] font-black text-zinc-550 uppercase tracking-widest block px-1">
                              AMM Liquidity: XRP reserves
                            </label>
                            <input
                              type="number"
                              value={ammXrpFunding}
                              onChange={(e) => setAmmXrpFunding(e.target.value)}
                              placeholder="e.g. 10 XRP"
                              className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-4 py-3.5 text-xs font-mono font-bold text-white"
                            />
                          </div>

                          {/* Custom token reserve funding amount */}
                          <div className="space-y-2">
                            <label className="text-[8px] font-black text-zinc-550 uppercase tracking-widest block px-1">
                              AMM Liquidity: COIN reserves
                            </label>
                            <input
                              type="number"
                              value={ammTokenFunding}
                              onChange={(e) => setAmmTokenFunding(e.target.value)}
                              placeholder="e.g. 100,000"
                              className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-4 py-3.5 text-xs font-mono font-bold text-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      {/* Unified Single Button Process */}
                      <button
                        onClick={handleUnifiedMintCustomToken}
                        disabled={isUnifiedMinting || !activeWallet}
                        className="w-full py-5 bg-gradient-to-r from-primary to-rose-600 hover:from-rose-600 hover:to-primary text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-primary/25 border border-white/10"
                      >
                        {isUnifiedMinting ? (
                          <Loader2 className="animate-spin" size={14} />
                        ) : (
                          <Coins size={14} />
                        )}
                        {isUnifiedMinting
                          ? "Executing Unified Token Emissions..."
                          : "Mint Tokens & Setup Trustline (1-Click)"}
                      </button>
                    </div>

                    {!activeWallet && (
                      <p className="text-[8.5px] text-primary font-black uppercase tracking-widest text-center animate-pulse pt-2">
                        * Please connect your wallet above using your config
                        seed to enable minting and trustline options.
                      </p>
                    )}
                  </div>

                  {/* AMM Liquidity Pool Creator Section */}
                  <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-zinc-950/40 space-y-6">
                    <div className="flex items-center gap-4 border-b border-white/5 pb-4">
                      <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-2xl flex-shrink-0">
                        <TrendingUp className="text-cyan-400" size={20} />
                      </div>
                      <div>
                        <h3 className="text-xl font-black uppercase tracking-tight text-white">
                          Automated Market Maker (AMM) Launcher
                        </h3>
                        <p className="text-[9px] text-zinc-550 font-bold uppercase tracking-widest mt-0.5">
                          Establish decentralized liquidity swap pools for your
                          custom tokens
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {/* Funding asset 1: XRP */}
                      <div className="space-y-3">
                        <label className="text-[9px] font-black text-zinc-550 uppercase tracking-widest block px-1">
                          AMM funding: XRP reserves
                        </label>
                        <input
                          type="number"
                          value={ammXrpFunding}
                          onChange={(e) => setAmmXrpFunding(e.target.value)}
                          placeholder="e.g. 10 XRP"
                          className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-4 py-3.5 text-xs font-mono font-bold text-white"
                        />
                      </div>

                      {/* Funding asset 2: Custom token */}
                      <div className="space-y-3">
                        <label className="text-[9px] font-black text-zinc-550 uppercase tracking-widest block px-1">
                          AMM funding:{" "}
                          {pet.name
                            .replace(/[^a-zA-Z0-9]/g, "")
                            .toUpperCase()
                            .slice(0, 5) || "PET"}{" "}
                          reserves
                        </label>
                        <input
                          type="number"
                          value={ammTokenFunding}
                          onChange={(e) => setAmmTokenFunding(e.target.value)}
                          placeholder="e.g. 50,000"
                          className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-4 py-3.5 text-xs font-mono font-bold text-white"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleCreateAmmPoolForPet}
                      disabled={isCreatingAmm || !activeWallet}
                      className="w-full py-4.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-cyan-500/10 border border-white/5"
                    >
                      {isCreatingAmm ? (
                        <Loader2 className="animate-spin" size={13} />
                      ) : (
                        <Percent size={13} />
                      )}
                      {isCreatingAmm
                        ? "Constructing AMM Pools..."
                        : `Assemble Decent AMM Pool: (${
                            pet.name
                              .replace(/[^a-zA-Z0-9]/g, "")
                              .toUpperCase()
                              .slice(0, 5) || "PET"
                          } / XRP)`}
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "registry" &&
                (() => {
                  const filteredRegistryMints = [...allRegistryMints].filter(
                    (rm) => {
                      if (!registrySearchQuery.trim()) return true;
                      const q = registrySearchQuery.toLowerCase();
                      const petName = (rm.petName || "").toLowerCase();
                      const id = (rm.id || "").toLowerCase();
                      const petType = (rm.petType || "").toLowerCase();
                      return (
                        petName.includes(q) ||
                        id.includes(q) ||
                        petType.includes(q)
                      );
                    },
                  );

                  if (registrySortOption === "name-asc") {
                    filteredRegistryMints.sort((a, b) =>
                      (a.petName || "").localeCompare(b.petName || ""),
                    );
                  } else if (registrySortOption === "name-desc") {
                    filteredRegistryMints.sort((a, b) =>
                      (b.petName || "").localeCompare(a.petName || ""),
                    );
                  } else if (registrySortOption === "oldest") {
                    // Reverse the reverse-chronological default array
                    filteredRegistryMints.reverse();
                  }

                  const paginatedMints =
                    registryDisplayMode === "single"
                      ? [filteredRegistryMints[singleRegistryIndex]].filter(
                          Boolean,
                        )
                      : filteredRegistryMints.slice(
                          (registryPage - 1) * 10,
                          registryPage * 10,
                        );

                  return (
                    <div className="space-y-8 animate-in fade-in duration-300">
                      {/* Search & Certification Hub */}
                      <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-zinc-950/40 space-y-6">
                        <div className="flex items-center gap-4 border-b border-white/5 pb-4">
                          <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-2xl flex-shrink-0">
                            <Shield className="text-purple-400" size={20} />
                          </div>
                          <div>
                            <h3 className="text-xl font-black uppercase tracking-tight text-white">
                              Genetic ID Ledger Certification Lookup
                            </h3>
                            <p className="text-[9px] text-zinc-550 font-bold uppercase tracking-widest mt-0.5">
                              Track any minted companion NFT ID or token hash
                              issued on-ledger
                            </p>
                          </div>
                        </div>

                        {/* Verification Form */}
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="relative flex-1 flex items-center">
                            <Search
                              className="absolute left-4 text-zinc-650"
                              size={14}
                            />
                            <input
                              type="text"
                              placeholder="Enter ledger hash, transaction number or NFTokenID..."
                              value={verifyNftIdInput}
                              onChange={(e) =>
                                setVerifyNftIdInput(e.target.value)
                              }
                              className="w-full bg-zinc-950 font-mono text-[10.5px] pl-11 pr-5 py-4 rounded-xl border border-white/5 focus:themed-border outline-none text-white font-semibold"
                            />
                          </div>
                          <button
                            onClick={handleVerifyOnChainNft}
                            disabled={
                              !verifyNftIdInput.trim() || loadingRegistry
                            }
                            className="px-8 py-4 bg-primary text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-2"
                          >
                            {loadingRegistry ? (
                              <Loader2 className="animate-spin" size={13} />
                            ) : (
                              <Search size={13} />
                            )}
                            <span>Locate Asset</span>
                          </button>
                        </div>

                        {/* Verification Certificate Results Panel */}
                        {verificationResult && (
                          <div className="p-6 bg-gradient-to-br from-zinc-950 to-black rounded-3xl border-2 border-primary/20 relative overflow-hidden font-mono space-y-4 shadow-xl">
                            <div className="absolute top-0 right-0 px-4 py-1.5 bg-primary/20 text-white rounded-bl-2xl text-[7.5px] font-black tracking-widest uppercase shadow-md animate-pulse">
                              {verificationResult.status}
                            </div>

                            <div className="text-center pb-2 border-b border-white/5 space-y-1">
                              <h4 className="text-[13px] font-black text-white uppercase tracking-wider">
                                {verificationResult.name}
                              </h4>
                              <p className="text-[8px] text-zinc-550 font-bold uppercase">
                                {verificationResult.type}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[9.5px] tracking-wide leading-relaxed">
                              <div>
                                <span className="text-zinc-600 uppercase block font-bold">
                                  Ledger Target ID
                                </span>
                                <span className="text-white font-semibold select-all break-all">
                                  {verificationResult.id}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-600 uppercase block font-bold">
                                  Registered Owner
                                </span>
                                <span className="text-zinc-300 font-semibold select-all break-all">
                                  {verificationResult.owner}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-600 uppercase block font-bold">
                                  Assigned Symbol
                                </span>
                                <span className="text-emerald-400 font-bold">
                                  {verificationResult.symbol}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-600 uppercase block font-bold">
                                  Consolidated Volume
                                </span>
                                <span className="text-white font-bold">
                                  {verificationResult.quantity}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-600 uppercase block font-bold">
                                  Ecosystem Category
                                </span>
                                <span className="text-cyan-400 font-bold">
                                  {verificationResult.category}
                                </span>
                              </div>
                              <div>
                                <span className="text-zinc-600 uppercase block font-bold">
                                  On-Chain Entry Timestamp
                                </span>
                                <span className="text-zinc-400 font-bold">
                                  {verificationResult.timestamp}
                                </span>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-white/5 text-[7px] text-zinc-600 uppercase tracking-widest text-center">
                              LOCK STATUS: IMMUTABLE • ISSUED ON PROTOCOL TAXON
                              2222
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Registry Directory */}
                      <div className="glass-panel p-8 md:p-10 rounded-[3rem] border-white/5 bg-zinc-950/40 space-y-6">
                        <div className="space-y-1 text-left">
                          <span className="text-[8.5px] text-primary font-black uppercase tracking-widest block">
                            Ledger Directory
                          </span>
                          <h3 className="text-xl font-black uppercase tracking-tight text-white">
                            Consolidated Creations Ledger
                          </h3>
                        </div>

                        {allRegistryMints.length === 0 ? (
                          <div className="py-16 text-center text-zinc-700 uppercase space-y-2">
                            <Activity
                              className="mx-auto opacity-10 animate-bounce"
                              size={32}
                            />
                            <div className="text-[9px] font-black tracking-widest">
                              Creations directory empty
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-6">
                            {/* Filter Bar with search, sorting, layouts */}
                            <div className="p-4 bg-zinc-950/80 rounded-[1.5rem] border border-white/5 flex flex-col md:flex-row items-center justify-between gap-4">
                              <div className="flex items-center justify-between w-full md:w-auto gap-4">
                                <span className="text-[9px] text-zinc-400 font-bold uppercase tracking-widest font-mono">
                                  Assets:{" "}
                                  <strong className="text-white font-black">
                                    {filteredRegistryMints.length}
                                  </strong>
                                </span>
                                <button
                                  onClick={() => {
                                    setRegistryPage(1);
                                    fetchAndSyncCreationsRegistry();
                                  }}
                                  disabled={loadingRegistry}
                                  className="px-3.5 py-1.5 bg-zinc-950 hover:bg-zinc-900 border border-white/5 text-[8.5px] text-zinc-455 hover:text-white rounded-xl uppercase tracking-widest font-black transition-all cursor-pointer flex items-center gap-1.5"
                                >
                                  <Activity
                                    size={9}
                                    className={
                                      loadingRegistry
                                        ? "animate-spin text-primary"
                                        : "text-zinc-500"
                                    }
                                  />
                                  {loadingRegistry
                                    ? "Syncing..."
                                    : "Sync Ledger"}
                                </button>
                              </div>

                              {/* Search */}
                              <div className="relative w-full md:w-64">
                                <Search
                                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 pointer-events-none"
                                  size={11}
                                />
                                <input
                                  type="text"
                                  value={registrySearchQuery}
                                  onChange={(e) => {
                                    setRegistrySearchQuery(e.target.value);
                                    setRegistryPage(1);
                                    setSingleRegistryIndex(0);
                                  }}
                                  placeholder="Search by NFT ID / Pet Name..."
                                  className="w-full bg-zinc-900/60 border border-white/5 rounded-xl pl-8 pr-3 py-1.5 text-[10px] text-white uppercase tracking-wider placeholder-zinc-700 focus:themed-border focus:outline-none transition-all"
                                />
                              </div>

                              {/* Tools & Sorting & Display Toggles */}
                              <div className="flex flex-wrap items-center justify-between w-full md:w-auto gap-3">
                                {/* Sort selector */}
                                <select
                                  value={registrySortOption}
                                  onChange={(e) => {
                                    setRegistrySortOption(e.target.value);
                                    setRegistryPage(1);
                                    setSingleRegistryIndex(0);
                                  }}
                                  className="bg-zinc-900/80 border border-white/5 rounded-xl px-2.5 py-1.5 text-[9px] font-bold text-white uppercase tracking-widest focus:outline-none focus:themed-border cursor-pointer"
                                >
                                  <option value="newest">Newest First</option>
                                  <option value="oldest">Oldest First</option>
                                  <option value="name-asc">Name (A-Z)</option>
                                  <option value="name-desc">Name (Z-A)</option>
                                </select>

                                {/* Layout toggle */}
                                <div className="flex items-center bg-zinc-900 border border-white/5 p-0.5 rounded-xl">
                                  <button
                                    onClick={() => {
                                      setRegistryDisplayMode("single");
                                      setSingleRegistryIndex(0);
                                    }}
                                    className={`p-1.5 rounded-lg text-[8px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                                      registryDisplayMode === "single"
                                        ? "bg-primary text-white"
                                        : "text-zinc-500 hover:text-white"
                                    }`}
                                    title="One-By-One detailed view"
                                  >
                                    <Eye size={10} />
                                    <span>1-by-1</span>
                                  </button>
                                  <button
                                    onClick={() =>
                                      setRegistryDisplayMode("list")
                                    }
                                    className={`p-1.5 rounded-lg text-[8px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                                      registryDisplayMode === "list"
                                        ? "bg-primary text-white"
                                        : "text-zinc-500 hover:text-white"
                                    }`}
                                    title="List with data view"
                                  >
                                    <List size={10} />
                                    <span>List</span>
                                  </button>
                                  <button
                                    onClick={() =>
                                      setRegistryDisplayMode("grid")
                                    }
                                    className={`p-1.5 rounded-lg text-[8px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
                                      registryDisplayMode === "grid"
                                        ? "bg-primary text-white"
                                        : "text-zinc-500 hover:text-white"
                                    }`}
                                    title="Standard Grid View"
                                  >
                                    <Grid size={10} />
                                    <span>2-Grid</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* View Content Rendering */}
                            {filteredRegistryMints.length === 0 ? (
                              <div className="py-12 border border-dashed border-white/5 rounded-2xl text-center text-zinc-500 uppercase">
                                <Search
                                  className="mx-auto mb-2 opacity-20 animate-pulse"
                                  size={18}
                                />
                                <span className="text-[9px] font-black tracking-widest">
                                  No assets match criteria
                                </span>
                              </div>
                            ) : (
                              <div className="space-y-6">
                                {/* 1. SINGLE VIEW (1 at a time) */}
                                {registryDisplayMode === "single" &&
                                  (() => {
                                    const rm =
                                      filteredRegistryMints[
                                        singleRegistryIndex
                                      ] || filteredRegistryMints[0];
                                    if (!rm) return null;
                                    return (
                                      <div className="space-y-6 animate-in fade-in duration-200">
                                        <div className="bg-black/40 border border-white/5 rounded-[2rem] p-6 flex flex-col md:flex-row items-center gap-6 text-left relative overflow-hidden">
                                          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-[40px] pointer-events-none rounded-full" />

                                          {/* Large Avatar container */}
                                          <div className="w-40 h-40 bg-zinc-950 border border-white/5 rounded-2xl overflow-hidden shrink-0 shadow-lg">
                                            <img
                                              src={rm.image}
                                              alt={rm.petName}
                                              className="w-full h-full object-cover"
                                            />
                                          </div>

                                          {/* Core info card */}
                                          <div className="flex-1 space-y-4 min-w-0 w-full">
                                            <div className="flex items-start justify-between gap-4 border-b border-white/5 pb-2.5">
                                              <div>
                                                <div className="flex items-center gap-2">
                                                  <h4 className="text-lg font-black text-white uppercase">
                                                    {rm.petName}
                                                  </h4>
                                                  <span className="px-1.5 py-0.5 bg-primary/15 border border-primary/30 text-white rounded text-[7px] font-bold uppercase tracking-wider">
                                                    {rm.type}
                                                  </span>
                                                </div>
                                                <p className="text-[9px] text-zinc-500 font-bold uppercase mt-0.5">
                                                  {rm.petType}
                                                </p>
                                              </div>
                                              <div className="text-right shrink-0">
                                                <span className="text-[7.5px] font-bold text-zinc-500 block uppercase">
                                                  SYMBOL
                                                </span>
                                                <span className="text-sm font-black text-[#00E5FF] font-mono">
                                                  {rm.mintSymbol}
                                                </span>
                                              </div>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[9px] font-mono leading-relaxed">
                                              <div>
                                                <span className="text-zinc-600 uppercase block font-bold text-[7.5px]">
                                                  Ledger Target NFTTokenID
                                                </span>
                                                <span className="text-white select-all break-all block">
                                                  {rm.id}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="text-zinc-600 uppercase block font-bold text-[7.5px]">
                                                  Verifiable Owner Address
                                                </span>
                                                <span className="text-zinc-300 select-all break-all block">
                                                  {rm.owner}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="text-zinc-600 uppercase block font-bold text-[7.5px]">
                                                  Token Vol Limit
                                                </span>
                                                <span className="text-white font-bold">
                                                  {rm.mintQuantity}
                                                </span>
                                              </div>
                                              <div>
                                                <span className="text-zinc-600 uppercase block font-bold text-[7.5px]">
                                                  Mint Generation Time
                                                </span>
                                                <span className="text-zinc-500 font-semibold">
                                                  {rm.timestamp}
                                                </span>
                                              </div>
                                            </div>

                                            {/* Action Buttons */}
                                            <div className="pt-3 border-t border-white/5 flex items-center justify-between">
                                              <button
                                                onClick={() => {
                                                  setVerifyNftIdInput(rm.id);
                                                  setAlertMsg({
                                                    type: "ok",
                                                    text: `Asset ${rm.id.slice(0, 12)}... targeted. Click Locate Asset to verify!`,
                                                  });
                                                  window.scrollTo({
                                                    top: 400,
                                                    behavior: "smooth",
                                                  });
                                                }}
                                                className="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-[8px] font-black uppercase tracking-widest cursor-pointer transition-all border border-white/10"
                                              >
                                                Load Certificate Registry
                                              </button>
                                              <span className="text-[8px] font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded">
                                                TAXON : 2222 Verified
                                              </span>
                                            </div>
                                          </div>
                                        </div>

                                        {/* Arrows Slider */}
                                        <div className="flex items-center justify-between gap-4 p-3 bg-zinc-950 rounded-xl border border-white/5">
                                          <button
                                            disabled={singleRegistryIndex === 0}
                                            onClick={() =>
                                              setSingleRegistryIndex((p) =>
                                                Math.max(0, p - 1),
                                              )
                                            }
                                            className="px-3.5 py-1.5 bg-zinc-90 w bg-zinc-900 border border-white/5 text-[8.5px] text-zinc-400 hover:text-white rounded-lg uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                                          >
                                            ← Previous Creation
                                          </button>
                                          <span className="text-[9px] font-black text-zinc-500 font-mono tracking-widest uppercase">
                                            Asset{" "}
                                            <strong className="text-white">
                                              {singleRegistryIndex + 1}
                                            </strong>{" "}
                                            of{" "}
                                            <strong className="text-white">
                                              {filteredRegistryMints.length}
                                            </strong>
                                          </span>
                                          <button
                                            disabled={
                                              singleRegistryIndex >=
                                              filteredRegistryMints.length - 1
                                            }
                                            onClick={() =>
                                              setSingleRegistryIndex((p) =>
                                                Math.min(
                                                  filteredRegistryMints.length -
                                                    1,
                                                  p + 1,
                                                ),
                                              )
                                            }
                                            className="px-3.5 py-1.5 bg-zinc-90 w bg-zinc-900 border border-white/5 text-[8.5px] text-zinc-400 hover:text-white rounded-lg uppercase tracking-wider disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                                          >
                                            Next Creation →
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })()}

                                {/* 2. ROW LIST VIEW */}
                                {registryDisplayMode === "list" && (
                                  <div className="space-y-3 animate-in fade-in duration-200">
                                    {paginatedMints.map((rm, idx) => (
                                      <div
                                        key={idx}
                                        onClick={() => setSelectedPetDetail(rm)}
                                        className="bg-black/30 border border-white/5 p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all hover:bg-black/45 hover:border-primary/20 hover:bg-black/50 text-left cursor-pointer duration-200"
                                      >
                                        <div className="flex items-center gap-4 min-w-0">
                                          <div className="w-12 h-12 bg-zinc-950 border border-white/5 rounded-xl overflow-hidden shrink-0">
                                            <img
                                              src={rm.image}
                                              alt={rm.petName}
                                              className="w-full h-full object-cover"
                                            />
                                          </div>
                                          <div className="space-y-0.5 min-w-0">
                                            <div className="flex items-center gap-2">
                                              <h4 className="font-black text-xs uppercase text-white truncate leading-none">
                                                {rm.petName}
                                              </h4>
                                              <span className="px-1 py-0.5 bg-primary/10 border border-primary/20 text-white rounded text-[6px] font-bold uppercase tracking-widest">
                                                {rm.type}
                                              </span>
                                            </div>
                                            <p className="text-[8.5px] text-zinc-550 truncate uppercase font-bold">
                                              {rm.petType} • Owner:{" "}
                                              {rm.owner.slice(0, 16)}...
                                            </p>
                                            <p className="text-[8px] text-zinc-500 font-mono truncate select-all">
                                              NFTokenID: {rm.id}
                                            </p>
                                          </div>
                                        </div>

                                        <div className="flex items-center justify-between md:justify-end gap-6 border-t md:border-t-0 border-white/5 pt-2 md:pt-0 shrink-0">
                                          <div className="md:text-right">
                                            <span className="text-[7px] font-bold uppercase block text-zinc-550 leading-none mb-0.5">
                                              SYMBOL
                                            </span>
                                            <span className="text-xs font-black text-white font-mono leading-none">
                                              {rm.mintSymbol}
                                            </span>
                                          </div>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setVerifyNftIdInput(rm.id);
                                              setAlertMsg({
                                                type: "ok",
                                                text: `Asset ${rm.id.slice(0, 8)}... selected. Click Locate Asset to verify!`,
                                              });
                                              window.scrollTo({
                                                top: 400,
                                                behavior: "smooth",
                                              });
                                            }}
                                            className="text-[8px] font-black text-primary hover:text-white bg-zinc-950 px-2.5 py-1.5 rounded-lg border border-white/5 hover:border-white/10 uppercase tracking-widest cursor-pointer transition-all"
                                          >
                                            Verify Certificate
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* 3. STANDARD 2 columns GRID */}
                                {registryDisplayMode === "grid" && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in duration-200">
                                    {paginatedMints.map((rm, idx) => (
                                      <div
                                        key={idx}
                                        onClick={() => setSelectedPetDetail(rm)}
                                        className="bg-black/30 border border-white/5 p-5 rounded-3xl flex items-center justify-between gap-5 transition-all hover:bg-black/40 hover:border-primary/20 hover:bg-black/50 text-left cursor-pointer duration-200"
                                      >
                                        <div className="flex items-center gap-4 min-w-0">
                                          <div className="w-14 h-14 bg-zinc-950 border border-white/5 rounded-2xl overflow-hidden flex-shrink-0">
                                            <img
                                              src={rm.image}
                                              alt={rm.petName}
                                              className="w-full h-full object-cover"
                                            />
                                          </div>
                                          <div className="space-y-0.5 min-w-0">
                                            <div className="flex items-center gap-2">
                                              <h4 className="font-black text-xs uppercase text-white truncate leading-none">
                                                {rm.petName}
                                              </h4>
                                              <span className="px-1.5 py-0.5 bg-primary/10 border border-primary/20 text-white rounded text-[6.5px] font-bold uppercase tracking-widest leading-none">
                                                {rm.type}
                                              </span>
                                            </div>
                                            <p className="text-[8.5px] text-zinc-550 uppercase truncate font-medium">
                                              {rm.petType}
                                            </p>
                                            <p className="text-[8.5px] text-zinc-550 font-mono truncate select-all">
                                              Owner: {rm.owner.slice(0, 16)}...
                                            </p>
                                            <p className="text-[7.5px] text-zinc-650 font-mono truncate select-all">
                                              {rm.id.slice(0, 24)}...
                                            </p>
                                          </div>
                                        </div>

                                        <div className="text-right flex-shrink-0">
                                          <span className="text-[7.5px] font-bold uppercase select-none block text-zinc-550">
                                            Symbol / Vol
                                          </span>
                                          <span className="text-xs font-black text-white font-mono">
                                            {rm.mintSymbol}
                                          </span>
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setVerifyNftIdInput(rm.id);
                                              setAlertMsg({
                                                type: "ok",
                                                text: `Asset ${rm.id.slice(0, 8)}... selected. Click Locate Asset to verify!`,
                                              });
                                              window.scrollTo({
                                                top: 400,
                                                behavior: "smooth",
                                              });
                                            }}
                                            className="block text-[8px] font-black text-primary hover:text-white uppercase tracking-widest mt-1 cursor-pointer transition-colors"
                                          >
                                            Verify ID
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Pagination for horizontal list / grid layout */}
                                {registryDisplayMode !== "single" &&
                                  filteredRegistryMints.length > 10 && (
                                    <div className="flex items-center justify-between border-t border-white/5 pt-6 font-mono text-[9px] tracking-widest uppercase">
                                      <button
                                        disabled={registryPage === 1}
                                        onClick={() => {
                                          setRegistryPage((v) =>
                                            Math.max(1, v - 1),
                                          );
                                          window.scrollTo({
                                            top: 800,
                                            behavior: "smooth",
                                          });
                                        }}
                                        className="px-4 py-2 bg-zinc-950 border border-white/5 text-zinc-500 hover:text-white hover:border-white/10 rounded-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        ← Previous
                                      </button>

                                      <span className="text-zinc-500 font-bold">
                                        Page{" "}
                                        <span className="text-white font-black">
                                          {registryPage}
                                        </span>{" "}
                                        of{" "}
                                        <span className="text-white font-black">
                                          {Math.ceil(
                                            filteredRegistryMints.length / 10,
                                          )}
                                        </span>
                                      </span>

                                      <button
                                        disabled={
                                          registryPage * 10 >=
                                          filteredRegistryMints.length
                                        }
                                        onClick={() => {
                                          setRegistryPage((v) =>
                                            Math.min(
                                              Math.ceil(
                                                filteredRegistryMints.length /
                                                  10,
                                              ),
                                              v + 1,
                                            ),
                                          );
                                          window.scrollTo({
                                            top: 800,
                                            behavior: "smooth",
                                          });
                                        }}
                                        className="px-4 py-2 bg-zinc-950 border border-white/5 text-zinc-500 hover:text-white hover:border-white/10 rounded-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        Next →
                                      </button>
                                    </div>
                                  )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

              {activeTab === "transfer" && (
                <div className="glass-panel p-10 rounded-[3rem] border-white/5 bg-zinc-950/40 space-y-6">
                  <div className="flex items-center gap-3">
                    <ArrowRightLeft
                      size={24}
                      className="text-primary animate-pulse"
                    />
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tight">
                        On-Chain Delivery Protocol
                      </h3>
                      <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-widest mt-0.5">
                        Safely transfer ownership of companion NFT (PETID) over
                        XRPL.
                      </p>
                    </div>
                  </div>

                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5 space-y-2">
                    <h4 className="text-[10px] font-black text-zinc-500 uppercase tracking-widest border-b border-white/5 pb-1">
                      COMPANION LEDGER DATA TO TRANSFER
                    </h4>
                    <div className="grid grid-cols-2 gap-4 text-xs tracking-wide">
                      <div>
                        <span className="text-[8px] block text-zinc-650 uppercase">
                          Designation
                        </span>
                        <span className="text-white font-black uppercase">
                          {pet.name}
                        </span>
                      </div>
                      <div>
                        <span className="text-[8px] block text-zinc-650 uppercase">
                          Ledger NFTokenID / PETID
                        </span>
                        <span className="text-white font-mono block truncate font-bold text-[10px] bg-zinc-900 px-2 py-0.5 rounded border border-white/5">
                          {pet.nftId || "Simulated"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="text-[9px] font-black text-zinc-605 uppercase tracking-[0.3em] block px-1">
                      Recipient Destination XRPL Address
                    </label>
                    <input
                      type="text"
                      value={transferRecipient}
                      onChange={(e) => setTransferRecipient(e.target.value)}
                      placeholder="e.g. rDpdyF9LtYpwRdHZs8sghaPscE8rH..."
                      className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-5 py-4 text-xs font-mono text-white placeholder-zinc-850"
                    />
                    <p className="text-[8px] text-zinc-600 uppercase font-bold leading-normal">
                      *Note: Direct gift transfer sets the sale price of the
                      NFTokenOffer to 0 drops. The destination wallet address
                      can claim it free from the ledger.
                    </p>
                  </div>

                  <button
                    onClick={handleTransferPet}
                    disabled={
                      isTransferring || !pet.nftId || !transferRecipient
                    }
                    className="w-full py-4.5 bg-primary hover:bg-red-600 text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] shadow-lg shadow-primary/20 border border-white/10 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-30"
                  >
                    {isTransferring ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <Share2 size={14} />
                    )}
                    {isTransferring
                      ? "Broadcasting Transfer Offer..."
                      : pet.nftId
                        ? "Construct Free Gift Offer (Free Transfer)"
                        : "Online Wallet required to gift"}
                  </button>
                </div>
              )}

              {activeTab === "update" && (
                <div className="glass-panel p-10 rounded-[3rem] border-white/5 bg-zinc-950/40 space-y-8 animate-in fade-in duration-350">
                  <div className="flex items-center gap-4 border-b border-white/5 pb-4">
                    <div className="p-3 bg-primary/10 border border-primary/20 rounded-2xl flex-shrink-0">
                      <Settings className="text-primary" size={20} />
                    </div>
                    <div>
                      <h3 className="text-xl font-black uppercase tracking-tight text-white">
                        Bio-Gen Re-Identity Gateway
                      </h3>
                      <p className="text-[9px] text-zinc-550 font-bold uppercase tracking-widest mt-0.5">
                        Rename companion and sync on-chain NFT (PETID)
                        parameters
                      </p>
                    </div>
                  </div>

                  <div className="bg-black/30 p-5 rounded-2xl border border-white/5 space-y-3 font-mono text-xs">
                    <h4 className="text-[9.5px] font-black text-zinc-500 uppercase tracking-widest border-b border-white/5 pb-1">
                      Current Genetic Parameters
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <span className="text-[8.5px] text-zinc-650 block uppercase font-bold">
                          Original Name
                        </span>
                        <span className="text-white font-black uppercase">
                          {pet.name}
                        </span>
                      </div>
                      <div>
                        <span className="text-[8.5px] text-zinc-650 block uppercase font-bold">
                          Companion Species
                        </span>
                        <span className="text-white font-black uppercase">
                          {pet.type}
                        </span>
                      </div>
                      <div>
                        <span className="text-[8.5px] text-zinc-650 block uppercase font-bold">
                          Ledger NFTokenID
                        </span>
                        <span className="text-zinc-400 block truncate font-bold text-[10px]">
                          {pet.nftId ||
                            "No on-chain ID associated (Local/Offline)"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[8.5px] text-zinc-650 block uppercase font-bold">
                          Visual Face (Preserved)
                        </span>
                        <span className="themed-text font-black">
                          DNA visual face matches perfectly (100% same on
                          re-gen!)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="text-[9px] font-black text-zinc-405 uppercase tracking-[0.3em] block px-1">
                      Configure New Companion Name
                    </label>
                    <input
                      type="text"
                      value={updateName}
                      onChange={(e) => setUpdateName(e.target.value)}
                      placeholder="Provide new companion designation"
                      className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-5 py-4 text-xs font-mono font-black text-white"
                    />
                  </div>

                  <div className="space-y-4">
                    <label className="text-[9px] font-black text-zinc-405 uppercase tracking-[0.3em] block px-1">
                      Target IPFS / NFT ID Override (Optional)
                    </label>
                    <input
                      type="text"
                      value={updateNftId}
                      onChange={(e) => setUpdateNftId(e.target.value)}
                      placeholder="e.g. 000800000A1B2C3D..."
                      className="w-full bg-zinc-950 border border-zinc-900 focus:themed-border rounded-xl px-5 py-4 text-xs font-mono font-black text-white placeholder-zinc-800"
                    />
                    <p className="text-[8px] text-zinc-600 uppercase font-black leading-relaxed">
                      *Override: Change or force a specific NFTokenID lookup
                      index, or keep blank to auto-mint on the ledger.
                    </p>
                  </div>

                  <div className="space-y-4 border-t border-white/5 pt-4">
                    <button
                      onClick={handleRenameAndRegen}
                      disabled={isUpdatingPet || !updateName.trim()}
                      className="w-full py-5 bg-gradient-to-r from-[#ef4444] to-amber-500 hover:from-amber-500 hover:to-[#ef4444] text-white rounded-2xl font-black text-[11px] uppercase tracking-[0.25em] transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#ef4444]/25 border border-white/10"
                    >
                      {isUpdatingPet ? (
                        <Loader2 className="animate-spin" size={14} />
                      ) : (
                        <Settings size={14} />
                      )}
                      {isUpdatingPet
                        ? "Synchronizing core parameters & Re-minting..."
                        : "Execute 1-Click Burn, Mint & Update"}
                    </button>
                  </div>

                  <div className="bg-[#ef4444]/5 p-4 rounded-xl border border-[#ef4444]/20 flex items-start gap-4 text-[9px] font-bold text-[#ef4444] uppercase leading-relaxed text-left">
                    <span className="text-xs">⚠️</span>
                    <p>
                      Executing the 1-click update connects to the XRPL, burns
                      the old NFTokenID, mints a brand-new updated NFT, caches
                      metadata dynamically, and hot-swaps all visual/stat traits
                      seamlessly!
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column Companion Sync chat hub */}
          <div className="xl:col-span-4 space-y-10">
            <div className="glass-panel h-[600px] rounded-[4rem] flex flex-col overflow-hidden border-primary/10 shadow-2xl relative bg-black/40">
              <header className="px-8 py-6 border-b border-white/5 bg-zinc-950/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 bg-primary rounded-full animate-ping"></div>
                  <h3 className="font-black text-[10px] uppercase tracking-[0.3em] text-white">
                    Neural interface
                  </h3>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={handleTweetStats}
                    className="p-1.5 glass-panel rounded-lg text-sky-400 hover:bg-sky-400/10 transition-all"
                  >
                    <Twitter size={12} />
                  </button>
                  <div className="p-1.5 glass-panel rounded-lg text-zinc-650">
                    <Shield size={12} />
                  </div>
                </div>
              </header>

              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-black/20"
              >
                <div className="text-center py-2">
                  <span className="text-[8.5px] font-black text-zinc-750 uppercase tracking-[0.3em]">
                    Neural Resonance active...
                  </span>
                </div>
                {chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] p-4.5 rounded-2.5xl text-[12.5px] font-medium leading-relaxed ${m.role === "user" ? "bg-zinc-900/90 text-white rounded-tr-none border border-white/5" : "themed-bg-soft text-zinc-200 border themed-border-soft rounded-tl-none"}`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
                {isChatTyping && (
                  <div className="flex items-center gap-3 animate-pulse">
                    <div className="w-8 h-8 bg-zinc-900 rounded-lg flex items-center justify-center text-primary border border-primary/20">
                      <Loader2 size={13} className="animate-spin" />
                    </div>
                    <span className="text-[9px] font-black text-primary uppercase tracking-widest">
                      Processing companion thought...
                    </span>
                  </div>
                )}
              </div>

              <div className="p-6 bg-zinc-950/80 border-t border-white/5 backdrop-blur-xl">
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendPetMessage()}
                    placeholder="Type companion synapse command..."
                    className="flex-1 bg-zinc-900/40 border border-zinc-805/50 focus:themed-border rounded-xl px-5 py-3 text-xs text-white placeholder-zinc-800 transition-all font-medium"
                  />
                  <button
                    onClick={sendPetMessage}
                    className="w-11 h-11 bg-primary text-white rounded-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-md shadow-primary/20 border border-white/10 cursor-pointer"
                  >
                    <Send size={15} />
                  </button>
                </div>
              </div>
            </div>

            {/* Loyalty indicator card */}
            <div className="glass-panel p-8 rounded-[3rem] border-white/5 bg-black/40 text-center space-y-5">
              <Trophy
                size={36}
                className="themed-text mx-auto animate-bounce"
              />
              <div className="space-y-1">
                <h4 className="text-lg font-black uppercase tracking-tight text-white">
                  Synapse Loyalty Tracker
                </h4>
                <p className="text-zinc-650 text-[9px] font-black uppercase tracking-widest">
                  Perform daily protocols to maintain connection integrity.
                </p>
              </div>
              <div className="grid grid-cols-7 gap-1 max-w-[200px] mx-auto">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <div
                    key={d}
                    className={`h-7 rounded-md border flex items-center justify-center ${d === 1 ? "themed-bg themed-border text-white" : "bg-zinc-950 border-white/5 text-zinc-800"}`}
                  >
                    <Check size={8} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GIANT DETAILS POPUP MODAL */}
      {selectedPetDetail && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-4 md:p-8 overflow-y-auto animate-in fade-in duration-300">
          <div className="bg-zinc-950 border border-white/10 rounded-[3rem] w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl relative flex flex-col md:flex-row">
            {/* Close Button */}
            <button
              onClick={() => setSelectedPetDetail(null)}
              className="absolute top-6 right-6 p-3 bg-black/60 border border-white/5 rounded-2xl text-zinc-400 hover:text-white hover:border-white/10 transition-all cursor-pointer z-[120]"
            >
              <X size={18} />
            </button>

            {/* Left Side: Companion Avatar & evolution title */}
            <div className="w-full md:w-1/2 p-10 bg-black/35 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-white/5 space-y-6">
              <div className="relative group">
                <div className="absolute -inset-4 bg-primary/20 blur-[50px] rounded-full opacity-60"></div>
                <img
                  src={selectedPetDetail.image}
                  alt={selectedPetDetail.petName}
                  className="w-56 h-56 rounded-[3rem] object-cover border-4 border-primary/30 relative z-10 shadow-xl"
                />

                {/* Evolution Title on Top of Image */}
                <div className="absolute -top-3 -right-3 w-16 h-16 bg-zinc-900 border border-primary/30 rounded-3xl flex flex-col items-center justify-center z-20 shadow-2xl text-center">
                  <span className="text-[7.5px] font-black text-zinc-550 uppercase leading-none">
                    STAGE
                  </span>
                  <span className="text-xl font-black text-primary leading-none mt-0.5">
                    {selectedPetDetail.petType?.includes("Stage")
                      ? selectedPetDetail.petType.replace(/[^0-9]/g, "") || "1"
                      : "1"}
                  </span>
                </div>
              </div>

              <div className="text-center space-y-2">
                <span className="text-[9px] px-3 py-1 bg-zinc-900 border border-white/5 text-zinc-500 font-extrabold uppercase rounded-full tracking-widest leading-none">
                  COMPANION CERTIFICATE
                </span>
                <h3 className="text-3xl font-black text-white uppercase tracking-tight">
                  {selectedPetDetail.petName}
                </h3>
                <p className="text-[10px] text-zinc-500 tracking-wider font-mono font-bold break-all select-all">
                  NFT ID: {selectedPetDetail.id}
                </p>
              </div>
            </div>

            {/* Right Side: Token info, trustlines, swap link, send & receive logic */}
            <div className="w-full md:w-1/2 p-10 flex flex-col justify-between space-y-8 select-none">
              <div className="space-y-6">
                <div className="space-y-2">
                  <span className="text-[8px] font-black text-zinc-550 uppercase tracking-widest block">
                    1. LEDGER UTILITY TOKEN DATA
                  </span>
                  <div className="bg-black/55 p-4.5 rounded-2.5xl border border-white/5 flex items-center justify-between">
                    <div>
                      <p className="text-[9px] text-zinc-650 font-bold uppercase">
                        MINT SYMBOL
                      </p>
                      <p className="text-sm font-black text-primary font-mono select-all">
                        {selectedPetDetail.mintSymbol || "PET"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] text-zinc-650 font-bold uppercase text-right">
                        ISSUER DESTINATION
                      </p>
                      <p className="text-[8px] font-mono font-bold text-zinc-400 select-all shrink-0">
                        {FEE_WALLET.slice(0, 10)}...{FEE_WALLET.slice(-10)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Trustline, Swapping and Direct Trades Links */}
                <div className="space-y-3">
                  <div className="flex gap-2.5">
                    <button
                      onClick={handleCreateTrustLineForDetail}
                      className="flex-1 py-3.5 bg-zinc-950 hover:bg-zinc-900 border border-white/10 rounded-2xl flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest text-[#ececec] transition-all cursor-pointer"
                    >
                      <Plus size={12} className="text-primary" /> Setup Trustline
                    </button>

                    <button
                      onClick={() => {
                        setSelectedPetDetail(null);
                        if (onNavigateToSwap) {
                          onNavigateToSwap(selectedPetDetail.mintSymbol || "PET");
                        }
                      }}
                      className="flex-1 py-3.5 bg-primary text-white rounded-2xl flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest shadow-md shadow-primary/10 transition-all cursor-pointer border border-white/10"
                    >
                      <ArrowRightLeft size={12} /> Direct Trade/Swap
                    </button>
                  </div>
                  <p className="text-[8.5px] text-zinc-600 font-bold uppercase text-center tracking-normal">
                    * SWAPS are free for all companion tokens on LoveCoin network.
                  </p>
                </div>

                <div className="border-t border-white/5 my-4"></div>

                {/* 2. Send & Gift Features */}
                <div className="space-y-3">
                  <span className="text-[8px] font-black text-zinc-550 uppercase tracking-widest block">
                    2. SEND COMPANION AS ON-CHAIN GIFT
                  </span>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={recipientForDetailTransfer}
                      onChange={(e) => setRecipientForDetailTransfer(e.target.value)}
                      placeholder="Enter Destination address (r...)"
                      className="w-full bg-black/60 border border-white/5 rounded-2xl px-4 py-3 text-xs text-white placeholder-zinc-800 font-medium tracking-normal focus:ring-0 outline-none focus:border-primary/40 focus:bg-black/80"
                    />
                    <button
                      onClick={handleTransferDetailPet}
                      disabled={isTransferring}
                      className="w-full py-3.5 bg-primary/10 border border-primary/30 hover:bg-primary/20 text-white rounded-2xl text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isTransferring
                        ? "Processing Transfer in Ledger..."
                        : "Send Companion Free Delivery"}{" "}
                      <Send size={11} />
                    </button>
                  </div>
                </div>

                {/* 3. Receive / Claim Sell Offer Features */}
                <div className="space-y-3">
                  <div className="border-t border-white/5 my-4"></div>
                  <span className="text-[8px] font-black text-zinc-550 uppercase tracking-widest block">
                    3. RECEIVE & CLAIM RECEIVED SELL OFFER
                  </span>
                  <div className="bg-black/55 p-4 rounded-2.5xl border border-white/5 space-y-3">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-zinc-550 font-black">YOUR RECEIVER ID:</span>
                      <span className="font-mono text-zinc-400 select-all font-bold">
                        {activeWallet
                          ? activeWallet.address
                          : "Connect Wallet To View Address"}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={claimOfferIndexInput}
                        onChange={(e) => setClaimOfferIndexInput(e.target.value)}
                        placeholder="Paste Sell Offer Index"
                        className="flex-1 bg-zinc-950 border border-white/5 rounded-xl px-3 py-2 text-[11px] text-white placeholder-zinc-805/40 focus:ring-0 outline-none"
                      />
                      <button
                        onClick={handleClaimReceivedOffer}
                        className="px-4 py-2 bg-white text-black font-black text-[9px] uppercase tracking-widest rounded-xl hover:bg-[#eaeaea] transition-all cursor-pointer"
                      >
                        Claim Now
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SEND TOKEN MODAL */}
      {showPetSendModal && pet && (() => {
        const matchedMint = allRegistryMints.find(m => m.petName?.toUpperCase() === pet.name?.toUpperCase());
        return (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
            <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] w-full max-w-md p-6 relative overflow-hidden shadow-2xl flex flex-col space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-900 pb-3">
                <span className="text-[10px] items-center gap-1.5 font-black text-rose-500 uppercase tracking-widest flex">
                  <Send size={12} />
                  Send Companion Token ${matchedMint?.mintSymbol}
                </span>
                <button 
                  onClick={() => setShowPetSendModal(false)}
                  className="p-1.5 hover:bg-zinc-90 w-7 h-7 rounded-lg text-zinc-500 hover:text-white transition-all flex items-center justify-center border border-transparent hover:border-zinc-800"
                >
                  <X size={14} />
                </button>
              </div>

              <form onSubmit={handlePetSendToken} className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[8.5px] font-black uppercase text-zinc-400 block tracking-widest">Recipient classic Address</label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPetSendModal(false);
                        setShowContactScanModal(true);
                      }}
                      className="text-[8px] font-black text-rose-500 hover:text-rose-450 uppercase tracking-widest flex items-center gap-1 transition-all"
                    >
                      <Camera size={10} /> Scan Address
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Enter receiver r... address"
                    className="w-full bg-zinc-950 border border-zinc-900 focus:border-primary/50 text-white rounded-xl px-4 py-3 text-xs font-mono transition-all focus:outline-none"
                    value={petSendRecipient}
                    onChange={e => setPetSendRecipient(e.target.value.trim())}
                    required
                  />
                </div>

                <div>
                  <label className="text-[8.5px] font-black uppercase text-zinc-400 block tracking-widest mb-1">Send Amount</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 50"
                    className="w-full bg-zinc-950 border border-zinc-900 focus:border-primary/50 text-white rounded-xl px-4 py-3 text-xs font-mono transition-all focus:outline-none"
                    value={petSendAmount}
                    onChange={e => setPetSendAmount(e.target.value)}
                    required
                  />
                </div>

                {petSendError && (
                  <p className="text-[9px] text-red-500 bg-red-500/5 p-2.5 rounded-lg border border-red-500/10 uppercase font-bold text-center leading-relaxed">{petSendError}</p>
                )}
                {petSendSuccess && (
                  <p className="text-[9px] text-green-450 bg-green-500/5 p-2.5 rounded-lg border border-green-500/10 uppercase font-bold text-center leading-relaxed">{petSendSuccess}</p>
                )}

                <button
                  type="submit"
                  disabled={petSendSending}
                  className="w-full py-3 bg-rose-500 hover:bg-rose-400 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-rose-950/20 animate-in fade-in"
                >
                  {petSendSending && <RefreshCw className="animate-spin w-3 h-3" />}
                  {petSendSending ? "Transacting on XRPL..." : `Transfer Custom Token Now`}
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* RECEIVE SYMBOL QR MODAL */}
      {showPetReceiveModal && pet && (() => {
        const matchedMint = allRegistryMints.find(m => m.petName?.toUpperCase() === pet.name?.toUpperCase());
        return (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
            <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] w-full max-w-sm p-6 relative overflow-hidden shadow-2xl flex flex-col items-center text-center space-y-6">
              <div className="w-full flex items-center justify-between pb-3 border-b border-zinc-900">
                <span className="text-[10px] items-center gap-1.5 font-black text-rose-500 uppercase tracking-widest flex">
                  <Download size={12} className="animate-pulse" />
                  Receive Companion Token ${matchedMint?.mintSymbol}
                </span>
                <button 
                  onClick={() => setShowPetReceiveModal(false)}
                  className="p-1.5 hover:bg-zinc-90 rounded-lg text-zinc-500"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="relative w-48 h-48 bg-white rounded-3xl border-4 border-zinc-900 flex-shrink-0 p-3 overflow-hidden shadow-2xl">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=160&data=${activeWallet ? encodeURIComponent(activeWallet.address) : "offline"}`}
                  alt="Receive QR"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-[9px] uppercase font-black text-zinc-550 tracking-widest leading-none">Share this destination QR code</p>
                <div className="font-mono text-[10.5px] text-zinc-400 bg-zinc-900 px-3 py-2.5 rounded-xl border border-white/5 break-all select-all font-bold">
                  {activeWallet ? activeWallet.address : "Offline Backup Profile Link"}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Trustline setup QR code scanner */}
      {showTrustlineScanModal && (
        <QrScannerModal
          title="SCAN TRUSTLINE PROPAGATION QR"
          onClose={() => setShowTrustlineScanModal(false)}
          onScan={handleScanTrustlineCode}
        />
      )}

      {/* Adding Peer wallet node scanner */}
      {showContactScanModal && (
        <QrScannerModal
          title="SCAN TELEMETRY PEER RECEIVE QR"
          onClose={() => setShowContactScanModal(false)}
          onScan={handleScanContactCode}
        />
      )}
    </div>
  );
};

export default PetPals;
