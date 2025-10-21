import React, { useState, useEffect } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { MdEdit, MdDelete, MdExpandLess, MdExpandMore } from "react-icons/md";
import courtImage from "./court.jpeg";

const EditableEntrant = ({ entrant, onSave, onCancel }) => {
  // Split the label into team members
  const members = entrant.label.split("/").map((m) => m.trim());
  const [player1, setPlayer1] = useState(members[0] || "");
  const [player2, setPlayer2] = useState(members[1] || "");

  const handleSave = () => {
    // Combine the two players with ' / ' separator, filtering out empty values
    const trimmedPlayers = [player1.trim(), player2.trim()].filter(Boolean);
    if (trimmedPlayers.length === 0) {
      onCancel();
      return;
    }

    const newLabel = trimmedPlayers.join(" / ");
    if (newLabel !== entrant.label) {
      onSave(newLabel);
    } else {
      onCancel();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      onCancel();
    }
  };

  return (
    <div className="editable-entrant">
      <div className="editable-entrant__inputs">
        <input
          type="text"
          value={player1}
          onChange={(e) => setPlayer1(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Player 1"
          autoFocus
          className="editable-entrant__input"
        />
        <input
          type="text"
          value={player2}
          onChange={(e) => setPlayer2(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Player 2"
          className="editable-entrant__input"
        />
      </div>
      <div className="editable-entrant__actions">
        <button
          type="button"
          onClick={handleSave}
          className="editable-entrant__button editable-entrant__button--save"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="editable-entrant__button editable-entrant__button--cancel"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

const MatchTeamDisplay = ({
  entrant,
  onEdit,
  onDelete,
  canManage,
  onDeleteRequest,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const members = entrant.label.split("/").map((m) => m.trim());
  const [player1, setPlayer1] = useState(members[0] || "");
  const [player2, setPlayer2] = useState(members[1] || "");

  const handleSave = () => {
    const trimmedPlayers = [player1.trim(), player2.trim()].filter(Boolean);
    if (trimmedPlayers.length === 0) {
      setIsEditing(false);
      return;
    }

    const newLabel = trimmedPlayers.join(" / ");
    if (newLabel !== entrant.label) {
      onEdit(entrant.id, newLabel);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    const members = entrant.label.split("/").map((m) => m.trim());
    setPlayer1(members[0] || "");
    setPlayer2(members[1] || "");
    setIsEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      handleCancel();
    }
  };

  if (isEditing) {
    return (
      <div className="court-card__match-team-edit">
        <input
          type="text"
          value={player1}
          onChange={(e) => setPlayer1(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Player 1"
          autoFocus
          className="court-card__match-team-input"
        />
        <span className="court-card__match-team-separator">/</span>
        <input
          type="text"
          value={player2}
          onChange={(e) => setPlayer2(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Player 2"
          className="court-card__match-team-input"
        />
        <button
          type="button"
          onClick={handleSave}
          className="court-card__match-team-button court-card__match-team-button--save"
        >
          Save
        </button>
        <button
          type="button"
          onClick={handleCancel}
          className="court-card__match-team-button court-card__match-team-button--cancel"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <span className="court-card__match-team-container">
      <span className="court-card__match-team">{entrant.label}</span>
      {canManage && (
        <span className="court-card__match-team-controls">
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="court-card__match-team-icon court-card__match-team-icon--edit"
            aria-label="Edit team"
          >
            <MdEdit />
          </button>
          <button
            type="button"
            onClick={() => onDeleteRequest(entrant.id, entrant.label)}
            className="court-card__match-team-icon court-card__match-team-icon--delete"
            aria-label="Delete team"
          >
            <MdDelete />
          </button>
        </span>
      )}
    </span>
  );
};

const Court = ({
  title,
  players,
  waiting,
  matchStartTime,
  onAdvance,
  onAddPlayer,
  onRemoveWaiting,
  onEditWaiting,
  onRemovePlaying,
  onEditPlaying,
  onReorderEntries,
  isAdmin,
  currentUser,
}) => {
  const [firstEntrant, setFirstEntrant] = useState("");
  const [secondEntrant, setSecondEntrant] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [showTimer, setShowTimer] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);
  const PLAYING_SLOT_COUNT = 2;
  const baseInputId = `${title.replace(/\s+/g, "-").toLowerCase()}-add-input`;

  // Update timer every second based on global matchStartTime from Firestore
  useEffect(() => {
    if (!matchStartTime) {
      setElapsedTime(0);
      return;
    }

    // Calculate initial elapsed time
    const calculateElapsed = () =>
      Math.floor((Date.now() - matchStartTime) / 1000);
    setElapsedTime(calculateElapsed());

    // Update every second
    const interval = setInterval(() => {
      setElapsedTime(calculateElapsed());
    }, 1000);

    return () => clearInterval(interval);
  }, [matchStartTime]);

  const handleSubmit = (event) => {
    event.preventDefault();

    const trimmedNames = [firstEntrant, secondEntrant]
      .map((name) => name.trim())
      .filter(Boolean);

    if (trimmedNames.length === 0) {
      return;
    }

    if (onAddPlayer) {
      onAddPlayer(trimmedNames.join(" / "));
    }

    setFirstEntrant("");
    setSecondEntrant("");
  };

  const canManageEntrant = (entrant) => {
    if (isAdmin) {
      return true;
    }

    if (!currentUser || !entrant.ownerUid) {
      return false;
    }

    return currentUser.uid === entrant.ownerUid;
  };

  const handleILost = () => {
    setShowConfirmation(true);
  };

  const handleConfirmLoss = () => {
    // Find the current user's team on the court
    const currentUserTeam = players.find(
      (player) => currentUser && player.ownerUid === currentUser.uid,
    );

    if (currentUserTeam && onRemovePlaying) {
      onRemovePlaying(currentUserTeam.id);
    }
    setShowConfirmation(false);
  };

  const handleCancelLoss = () => {
    setShowConfirmation(false);
  };

  const handleDragEnd = ({ destination, source }) => {
    if (!destination || destination.index === source.index) {
      return;
    }

    if (!isAdmin || !onReorderEntries) {
      return;
    }

    const combined = [...players, ...waiting];
    const [moved] = combined.splice(source.index, 1);
    combined.splice(destination.index, 0, moved);

    const nextPlaying = combined.slice(0, PLAYING_SLOT_COUNT);
    const nextWaiting = combined.slice(PLAYING_SLOT_COUNT);

    onReorderEntries(nextPlaying, nextWaiting);
  };

  const isCurrentUserPlaying = players.some(
    (player) => currentUser && player.ownerUid === currentUser.uid,
  );

  // Find current user's position in queue
  const currentUserQueueIndex = waiting.findIndex(
    (entrant) => currentUser && entrant.ownerUid === currentUser.uid,
  );
  const currentUserQueuePosition =
    currentUserQueueIndex >= 0 ? currentUserQueueIndex + 1 : null;

  const canSubmit =
    firstEntrant.trim().length > 0 || secondEntrant.trim().length > 0;

  const canAdvance = players.length > 0 || waiting.length > 0;

  const [leftEntry, rightEntry] = players;

  const formatTeamMembers = (label) =>
    label
      ?.split("/")
      .map((member) => member.trim())
      .filter(Boolean) || [];

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const renderPlayingEntrant = (entrant, position) => {
    if (!entrant) return null;

    const members = formatTeamMembers(entrant.label);

    // For two members, split them across top and bottom of the court half
    if (members.length === 2) {
      return (
        <div
          className={`court-card__team-split court-card__team-split--${position}`}
          aria-label={`Team on the ${position} side of the court`}
        >
          <div className="court-card__team-member court-card__team-member--top">
            <span className="court-card__team-name">{members[0]}</span>
          </div>
          <div className="court-card__team-member court-card__team-member--bottom">
            <span className="court-card__team-name">{members[1]}</span>
          </div>
        </div>
      );
    }

    // For single member, display centered
    return (
      <div
        className={`court-card__team court-card__team--${position}`}
        aria-label={`Team on the ${position} side of the court`}
      >
        <span className="court-card__team-name">{members[0]}</span>
      </div>
    );
  };

  const renderQueueEntrant = (
    entrant,
    index,
    section,
    playingCount,
    {
      dragHandleProps,
      draggableProps,
      draggableRef,
      isDragging,
      isDragDisabled,
    } = {},
  ) => {
    const canManage = canManageEntrant(entrant);
    const isEditing = editingId === entrant.id;
    const itemClasses = ["court-card__queue-item"];
    const isCurrentUsersQueueEntry =
      section === "waiting" &&
      !isAdmin &&
      currentUser &&
      entrant.ownerUid === currentUser.uid;

    if (section === "playing") {
      itemClasses.push("court-card__queue-item--playing");
    }

    if (isDragging) {
      itemClasses.push("court-card__queue-item--dragging");
    }

    if (isEditing) {
      itemClasses.push("court-card__queue-item--editing");
    }

    if (isCurrentUsersQueueEntry) {
      itemClasses.push("court-card__queue-item--current-user");
    }

    const numberClasses = ["court-card__queue-number"];
    if (section === "playing") {
      numberClasses.push("court-card__queue-number--playing");
    }

    const effectivePlayingCount = Math.min(playingCount, PLAYING_SLOT_COUNT);
    const positionLabel =
      section === "waiting" ? index - effectivePlayingCount + 1 : index + 1;

    const editHandler = section === "playing" ? onEditPlaying : onEditWaiting;
    const removeHandler =
      section === "playing" ? onRemovePlaying : onRemoveWaiting;

    const saveEntrant = (newLabel) => {
      if (editHandler) {
        editHandler(entrant.id, newLabel);
      }
      setEditingId(null);
    };

    const removeEntrant = () => {
      if (removeHandler) {
        removeHandler(entrant.id);
      }
      setEditingId(null);
    };

    const sharedLiProps = {
      className: itemClasses.join(" "),
      ref: draggableRef,
      ...(draggableProps || {}),
    };

    if (isEditing && canManage) {
      return (
        <li {...sharedLiProps}>
          {isAdmin && (
            <span
              className="court-card__queue-drag-handle court-card__queue-drag-handle--disabled"
              aria-hidden="true"
            >
              ☰
            </span>
          )}
          <span className={numberClasses.join(" ")}>{positionLabel}</span>
          <div className="court-card__queue-editable-container">
            <EditableEntrant
              entrant={entrant}
              onSave={saveEntrant}
              onCancel={() => setEditingId(null)}
            />
          </div>
        </li>
      );
    }

    const dragRegionProps =
      isAdmin && !isDragDisabled ? dragHandleProps || {} : {};

    return (
      <li {...sharedLiProps}>
        <div
          className="court-card__queue-drag-region"
          {...dragRegionProps}
          data-drag-enabled={isAdmin && !isDragDisabled}
        >
          {isAdmin && (
            <span
              className={`court-card__queue-drag-handle${
                isDragDisabled ? " court-card__queue-drag-handle--disabled" : ""
              }`}
              aria-hidden="true"
            >
              ☰
            </span>
          )}
          <span className={numberClasses.join(" ")}>{positionLabel}</span>
          <span className="court-card__queue-label">{entrant.label}</span>
        </div>
        {canManage ? (
          <div className="court-card__queue-actions">
            <button
              type="button"
              onClick={() => setEditingId(entrant.id)}
              className="court-card__queue-icon-button court-card__queue-icon-button--edit"
              aria-label="Edit team"
            >
              <MdEdit />
            </button>
            {removeHandler && (
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirmation({
                    id: entrant.id,
                    label: entrant.label,
                    handler: removeHandler,
                  })
                }
                className="court-card__queue-icon-button court-card__queue-icon-button--delete"
                aria-label={
                  section === "playing"
                    ? `Remove ${entrant.label} from court`
                    : `Remove ${entrant.label} from queue`
                }
              >
                <MdDelete />
              </button>
            )}
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <section className="court-card">
      <div className="court-card__header">
        <h2>{title}</h2>
        {currentUserQueuePosition && (
          <div className="court-card__user-position">
            You're #{currentUserQueuePosition} in queue
          </div>
        )}
      </div>

      <div
        className={`court-card__surface ${
          players.length === 0 ? "court-card__surface--empty" : ""
        }`}
      >
        <img
          src={courtImage}
          alt="Badminton court diagram"
          className="court-card__surface-image"
        />
        {players.length === 0 ? (
          <span className="court-card__surface-message">Court Open</span>
        ) : (
          <>
            <div className="court-card__teams">
              {renderPlayingEntrant(leftEntry, "left")}
              {renderPlayingEntrant(rightEntry, "right")}
            </div>
            {isCurrentUserPlaying && (
              <button
                type="button"
                className="court-card__i-lost-center"
                onClick={handleILost}
              >
                I Lost
              </button>
            )}
          </>
        )}
      </div>

      {leftEntry && rightEntry && (
        <div className="court-card__match">
          <div className="court-card__match-teams">
            <MatchTeamDisplay
              entrant={leftEntry}
              onEdit={onEditPlaying}
              onDelete={onRemovePlaying}
              canManage={!isAdmin && canManageEntrant(leftEntry)}
              onDeleteRequest={(id, label) =>
                setDeleteConfirmation({ id, label, handler: onRemovePlaying })
              }
            />
            <span className="court-card__match-vs">vs</span>
            <MatchTeamDisplay
              entrant={rightEntry}
              onEdit={onEditPlaying}
              onDelete={onRemovePlaying}
              canManage={!isAdmin && canManageEntrant(rightEntry)}
              onDeleteRequest={(id, label) =>
                setDeleteConfirmation({ id, label, handler: onRemovePlaying })
              }
            />
          </div>
          {matchStartTime && (
            <>
              {showTimer ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowTimer(!showTimer)}
                    className="court-card__match-toggle-icon"
                    aria-label="Hide timer"
                  >
                    <MdExpandLess />
                  </button>
                  <span className="court-card__match-time">
                    {formatTime(elapsedTime)}
                  </span>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTimer(!showTimer)}
                  className="court-card__match-toggle"
                  aria-label="Show timer"
                >
                  Timer
                </button>
              )}
            </>
          )}
        </div>
      )}

      <div className="court-card__queue">
        <h3>Queue</h3>
        {isAdmin ? (
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable
              droppableId={`entrants-${title.replace(/\s+/g, "-").toLowerCase()}`}
            >
              {(dropProvided) => (
                <ol
                  className="court-card__queue-list"
                  ref={dropProvided.innerRef}
                  {...dropProvided.droppableProps}
                >
                  <li
                    key="section-playing"
                    className="court-card__queue-section-title"
                  >
                    Currently Playing
                  </li>
                  {players.length === 0 && (
                    <li
                      key="section-playing-empty"
                      className="court-card__queue-placeholder"
                    >
                      No players on court
                    </li>
                  )}
                  {players.map((entrant, index) => (
                    <Draggable
                      key={entrant.id}
                      draggableId={entrant.id}
                      index={index}
                      isDragDisabled={editingId === entrant.id}
                    >
                      {(dragProvided, snapshot) =>
                        renderQueueEntrant(
                          entrant,
                          index,
                          "playing",
                          players.length,
                          {
                            dragHandleProps: dragProvided.dragHandleProps,
                            draggableProps: dragProvided.draggableProps,
                            draggableRef: dragProvided.innerRef,
                            isDragging: snapshot.isDragging,
                            isDragDisabled: editingId === entrant.id,
                          },
                        )
                      }
                    </Draggable>
                  ))}
                  {Array.from(
                    {
                      length: Math.max(0, PLAYING_SLOT_COUNT - players.length),
                    },
                    (_, slotIndex) => {
                      const slotNumber = players.length + slotIndex + 1;
                      return (
                        <li
                          key={`open-slot-${slotIndex}`}
                          className="court-card__queue-placeholder court-card__queue-placeholder--droppable"
                        >
                          Slot {slotNumber}: Drag a team here to start playing
                        </li>
                      );
                    },
                  )}
                  <li
                    key="section-divider"
                    className="court-card__queue-section-divider"
                    aria-hidden="true"
                  />
                  <li
                    key="section-waiting"
                    className="court-card__queue-section-title"
                  >
                    Queue
                  </li>
                  {waiting.length === 0 && (
                    <li
                      key="section-waiting-empty"
                      className="court-card__queue-placeholder"
                    >
                      No players waiting
                    </li>
                  )}
                  {waiting.map((entrant, index) => {
                    const overallIndex = players.length + index;
                    return (
                      <Draggable
                        key={entrant.id}
                        draggableId={entrant.id}
                        index={overallIndex}
                        isDragDisabled={editingId === entrant.id}
                      >
                        {(dragProvided, snapshot) =>
                          renderQueueEntrant(
                            entrant,
                            overallIndex,
                            "waiting",
                            players.length,
                            {
                              dragHandleProps: dragProvided.dragHandleProps,
                              draggableProps: dragProvided.draggableProps,
                              draggableRef: dragProvided.innerRef,
                              isDragging: snapshot.isDragging,
                              isDragDisabled: editingId === entrant.id,
                            },
                          )
                        }
                      </Draggable>
                    );
                  })}
                  {dropProvided.placeholder}
                </ol>
              )}
            </Droppable>
          </DragDropContext>
        ) : waiting.length === 0 ? (
          <p className="court-card__empty">No players waiting</p>
        ) : (
          <ol className="court-card__queue-list">
            {waiting.map((entrant, index) =>
              renderQueueEntrant(
                entrant,
                players.length + index,
                "waiting",
                players.length,
              ),
            )}
          </ol>
        )}
      </div>

      {showConfirmation && (
        <div className="modal-overlay" onClick={handleCancelLoss}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Confirm Loss</h3>
            <p className="modal-message">
              Remove your team from the court and move the queue forward.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-button modal-button--cancel"
                onClick={handleCancelLoss}
              >
                Cancel
              </button>
              <button
                type="button"
                className="modal-button modal-button--confirm"
                onClick={handleConfirmLoss}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmation && (
        <div
          className="modal-overlay"
          onClick={() => setDeleteConfirmation(null)}
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Confirm Deletion</h3>
            <p className="modal-message">
              Are you sure you want to remove{" "}
              <strong>{deleteConfirmation.label}</strong>?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-button modal-button--cancel"
                onClick={() => setDeleteConfirmation(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="modal-button modal-button--delete"
                onClick={() => {
                  deleteConfirmation.handler(deleteConfirmation.id);
                  setDeleteConfirmation(null);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <form className="court-card__admin" onSubmit={handleSubmit}>
        <label
          htmlFor={`${baseInputId}-player-one`}
          className="court-card__admin-label"
        >
          Add players to the queue
        </label>
        <div className="court-card__admin-row">
          <input
            id={`${baseInputId}-player-one`}
            value={firstEntrant}
            onChange={(event) => setFirstEntrant(event.target.value)}
            placeholder="Player 1"
            className="court-card__admin-input"
          />
          <input
            id={`${baseInputId}-player-two`}
            value={secondEntrant}
            onChange={(event) => setSecondEntrant(event.target.value)}
            placeholder="Player 2"
            className="court-card__admin-input"
          />
          <button
            type="submit"
            className="court-card__admin-submit"
            disabled={!canSubmit}
          >
            Queue
          </button>
        </div>
      </form>
    </section>
  );
};

export default Court;
