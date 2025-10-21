import React, { useState, useEffect } from "react";
import Court from "./Court";
import AppBar from "./components/AppBar/AppBar";
import { useAuth } from "./context/AuthContext";
import { isAdminEmail } from "./config/adminConfig";
import {
  initializeCourts,
  subscribeToCourts,
  addPlayerToCourt,
  removePlayerFromCourt,
  updatePlayerInCourt,
  advanceCourt as advanceCourtInFirestore,
  reorderCourtEntrants,
} from "./firebase/courtRepository";
import "./App.css";

const COURTS = [
  { id: "court1", title: "Court 1" },
  { id: "court2", title: "Court 2" },
];

// Development mode configuration
// const DEV_MODE = true; // Set to false to disable mock data
const DEV_MODE = false; // Set to false to disable mock data

const DEV_MOCK_DATA = {
  court1: {
    playing: [
      { id: "dev-1", label: "Alice / Bob", ownerUid: null, ownerEmail: null },
      {
        id: "dev-2",
        label: "Charlie / Dana",
        ownerUid: null,
        ownerEmail: null,
      },
    ],
    waiting: [
      { id: "dev-3", label: "Eve / Frank", ownerUid: null, ownerEmail: null },
      { id: "dev-4", label: "Grace / Henry", ownerUid: null, ownerEmail: null },
      { id: "dev-5", label: "Ivy", ownerUid: null, ownerEmail: null },
    ],
    matchStartTime: Date.now(),
  },
};

const createCourtState = (courtId) => {
  if (DEV_MODE && DEV_MOCK_DATA[courtId]) {
    return DEV_MOCK_DATA[courtId];
  }
  return {
    playing: [],
    waiting: [],
    matchStartTime: null,
  };
};

const formatEntrant = (rawValue) => {
  if (!rawValue) {
    return "";
  }

  const normalised = rawValue
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map((segment) => segment.split(/\s+/).filter(Boolean).join(" "))
    .join(" / ");

  return normalised.trim();
};

const generateEntrantId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `entrant-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const createEntrantRecord = (label, owner) => ({
  id: generateEntrantId(),
  label,
  ownerUid: owner?.uid ?? null,
  ownerEmail: owner?.email ?? null,
});

const App = () => {
  const { user } = useAuth();
  const [courts, setCourts] = useState(() =>
    COURTS.reduce(
      (accumulator, { id }) => ({
        ...accumulator,
        [id]: createCourtState(id),
      }),
      {},
    ),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isAdmin = user ? isAdminEmail(user.email) : false;

  // Initialize courts and subscribe to real-time updates
  useEffect(() => {
    // Skip Firestore sync when in dev mode
    if (DEV_MODE) {
      setLoading(false);
      return;
    }

    if (!user) {
      setLoading(false);
      return;
    }

    const courtIds = COURTS.map((court) => court.id);

    // Initialize courts in Firestore if they don't exist
    initializeCourts(courtIds)
      .then(() => {
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error initializing courts:", err);
        setError("Failed to initialize courts");
        setLoading(false);
      });

    // Subscribe to real-time updates
    const unsubscribe = subscribeToCourts(
      courtIds,
      (updatedCourts) => {
        setCourts(updatedCourts);
      },
      (err) => {
        console.error("Error subscribing to courts:", err);
        setError("Failed to sync court data");
      },
    );

    return () => {
      unsubscribe();
    };
  }, [user]);

  const handleAddPlayer = async (courtId, rawName) => {
    const formattedName = formatEntrant(rawName);

    if (!formattedName) {
      return;
    }

    const entrant = createEntrantRecord(formattedName, user);

    try {
      await addPlayerToCourt(courtId, entrant, isAdmin);
    } catch (err) {
      console.error("Error adding player:", err);
      // Show error to user
      if (err.message === "You already have an entry in this court") {
        alert(
          "You already have an entry in this court. Please edit or remove your existing entry first.",
        );
      } else if (err.message === "Player with this name already in queue") {
        alert("A player with this name is already in the queue.");
      } else {
        alert("Failed to add player. Please try again.");
      }
    }
  };

  const handleAdvanceCourt = async (courtId) => {
    if (!isAdmin) {
      return;
    }

    try {
      await advanceCourtInFirestore(courtId);
    } catch (err) {
      console.error("Error advancing court:", err);
    }
  };

  const handleRemovePlayer = async (courtId, entrantId) => {
    const court = courts[courtId];
    if (!court) {
      return;
    }

    // Check if player is in playing or waiting
    const targetEntrant =
      court.playing?.find((entrant) => entrant.id === entrantId) ||
      court.waiting?.find((entrant) => entrant.id === entrantId);

    if (!targetEntrant) {
      return;
    }

    const canManage =
      isAdmin ||
      (user && targetEntrant.ownerUid && targetEntrant.ownerUid === user.uid);

    if (!canManage) {
      return;
    }

    try {
      await removePlayerFromCourt(courtId, entrantId);
    } catch (err) {
      console.error("Error removing player:", err);
    }
  };

  const handleUpdatePlayer = async (courtId, entrantId, nextName) => {
    const formattedName = formatEntrant(nextName);

    if (!formattedName) {
      return;
    }

    const court = courts[courtId];
    if (!court) {
      return;
    }

    // Check if player is in playing or waiting
    const targetEntrant =
      court.playing?.find((entrant) => entrant.id === entrantId) ||
      court.waiting?.find((entrant) => entrant.id === entrantId);

    if (!targetEntrant) {
      return;
    }

    const canManage =
      isAdmin ||
      (user && targetEntrant.ownerUid && targetEntrant.ownerUid === user.uid);

    if (!canManage) {
      return;
    }

    try {
      await updatePlayerInCourt(courtId, entrantId, formattedName);
    } catch (err) {
      console.error("Error updating player:", err);
      if (err.message === "Another player with this name already exists") {
        alert("Another player with this name already exists");
      }
    }
  };

  const handleReorderEntrants = async (courtId, nextPlaying, nextWaiting) => {
    if (!isAdmin) {
      return;
    }

    const previousCourt = courts[courtId];
    if (!previousCourt) {
      return;
    }

    const previousPlaying = (previousCourt.playing || []).map((entrant) => ({
      ...entrant,
    }));
    const previousWaiting = (previousCourt.waiting || []).map((entrant) => ({
      ...entrant,
    }));

    const clonedPlaying = nextPlaying.map((entrant) => ({ ...entrant }));
    const clonedWaiting = nextWaiting.map((entrant) => ({ ...entrant }));

    const applyLocalState = (playing, waiting) =>
      setCourts((prevCourts) => {
        const current = prevCourts[courtId];
        if (!current) {
          return prevCourts;
        }

        return {
          ...prevCourts,
          [courtId]: {
            ...current,
            playing,
            waiting,
          },
        };
      });

    applyLocalState(clonedPlaying, clonedWaiting);

    if (DEV_MODE) {
      return;
    }

    try {
      await reorderCourtEntrants(courtId, clonedPlaying, clonedWaiting);
    } catch (err) {
      console.error("Error reordering queue:", err);
      applyLocalState(previousPlaying, previousWaiting);
    }
  };

  return (
    <div className="app">
      <AppBar />
      <div className="app__content">
        {!user ? (
          <div className="app__signin-prompt">
            <p>Please sign in to view and manage courts.</p>
          </div>
        ) : loading ? (
          <div className="app__signin-prompt">
            <p>Loading courts...</p>
          </div>
        ) : error ? (
          <div className="app__signin-prompt">
            <p style={{ color: "#c62828" }}>{error}</p>
          </div>
        ) : (
          <>
            <header className="app__header"></header>
            <main className="courts">
              {COURTS.map(({ id, title }) => (
                <Court
                  key={id}
                  title={title}
                  players={courts[id]?.playing || []}
                  waiting={courts[id]?.waiting || []}
                  matchStartTime={courts[id]?.matchStartTime || null}
                  onAdvance={() => handleAdvanceCourt(id)}
                  onAddPlayer={(name) => handleAddPlayer(id, name)}
                  onRemovePlaying={(entrantId) =>
                    handleRemovePlayer(id, entrantId)
                  }
                  onEditPlaying={(entrantId, nextName) =>
                    handleUpdatePlayer(id, entrantId, nextName)
                  }
                  onRemoveWaiting={(entrantId) =>
                    handleRemovePlayer(id, entrantId)
                  }
                  onEditWaiting={(entrantId, nextName) =>
                    handleUpdatePlayer(id, entrantId, nextName)
                  }
                  onReorderEntries={(nextPlaying, nextWaiting) =>
                    handleReorderEntrants(id, nextPlaying, nextWaiting)
                  }
                  isAdmin={isAdmin}
                  currentUser={user}
                />
              ))}
            </main>
          </>
        )}
      </div>
    </div>
  );
};

export default App;
