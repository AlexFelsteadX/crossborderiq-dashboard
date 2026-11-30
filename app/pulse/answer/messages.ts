export const INVALID_LINK = {
  title: "This link is not valid",
  body: "The link may have been changed or copied incompletely. Please use the button in your email again, or sign in to answer on the dashboard.",
}

export const NOT_LIVE = {
  title: "This question is closed",
  body: "This question is no longer taking answers. Sign in to see the results and this week's other questions.",
}

export const NOT_AVAILABLE = {
  title: "This question is not available",
  body: "We could not record an answer for this question on your account. Sign in to see the questions open to you.",
}

export const SERVER_ERROR = {
  title: "Something went wrong",
  body: "We could not record your answer just now. Please try the link in your email again in a few minutes.",
}

export function messageForError(error: string | undefined) {
  switch (error) {
    case "not_live":
      return NOT_LIVE
    case "not_available":
      return NOT_AVAILABLE
    case "invalid_link":
    case "invalid_answer":
      return INVALID_LINK
    default:
      return SERVER_ERROR
  }
}
