import React, { useEffect, useState } from "react"
import { useCognitoUserGroups, useCredentials, useUserId } from "src/auth"
import { Button } from "src/components"
import * as Dailp from "src/graphql/dailp"
import { CommentAction, CommentPanel } from "../comment-panel/comment-panel"
import { useCommentStateContext } from "../comment-panel/comment-state-context"
import { TranslatedParagraph } from "../segment/segment"
import * as css from "./comment-section.css"
import { EditButton as CommentEditButton } from "./edit-comment-feature"
import {
  FormProvider as FormProviderComment,
  useForm,
} from "./edit-comment-form-context"

export const CommentSection = (p: {
  parent: Dailp.FormFieldsFragment | TranslatedParagraph
}) => {
  return (
    <FormProviderComment>
      <div>
        {p.parent.__typename === "DocumentParagraph" ? (
          <ParagraphCommentSection paragraph={p.parent} />
        ) : p.parent.__typename === "AnnotatedForm" ? (
          <WordCommentSection word={p.parent} />
        ) : (
          ""
        )}
      </div>
    </FormProviderComment>
  )
}

export const WordCommentSection = (p: { word: Dailp.FormFieldsFragment }) => {
  const [{ data }] = Dailp.useWordCommentsQuery({
    variables: { wordId: p.word.id },
  })
  const userName = useUserId()
  const { isEditingComment } = useForm()
  const { setIsCommenting } = useCommentStateContext()

  const wordComments = data?.wordById.comments
  // Only show the edit button if user is in a group that can edit comments.
  return (
    <div>
      {wordComments?.map((comment) => (
        <div>
          {isEditingComment === comment.id ? (
            <>
              <CommentPanel
                segment={p.word}
                setIsCommenting={setIsCommenting}
                commentAction={CommentAction.EditComment}
                commentObject={comment}
              />
              {userName === comment.postedBy.id ? (
                <>
                  <div className={css.editButtonMargin}>
                    <CommentEditButton commentId={comment.id as string} />
                  </div>
                </>
              ) : (
                ""
              )}
            </>
          ) : (
            <>
              <CommentHeader comment={comment} />
              <CommentBody comment={comment} />
            </>
          )}
        </div>
      ))}
    </div>
  )
}

export const ParagraphCommentSection = (p: {
  paragraph: TranslatedParagraph
}) => {
  const [{ data }] = Dailp.useParagraphCommentsQuery({
    variables: { paragraphId: p.paragraph.id },
  })
  const userName = useUserId()
  const { isEditingComment } = useForm()
  const { setIsCommenting } = useCommentStateContext()

  const paragraphComments = data?.paragraphById.comments

  return (
    <div>
      {paragraphComments?.map((comment) => (
        <div>
          {isEditingComment === comment.id ? (
            <>
              <CommentPanel
                segment={p.paragraph}
                setIsCommenting={setIsCommenting}
                commentAction={CommentAction.EditComment}
                commentObject={comment}
              />
              {userName === comment.postedBy.id ? (
                <div className={css.editButtonMargin}>
                  <CommentEditButton commentId={comment.id as string} />
                </div>
              ) : (
                ""
              )}
            </>
          ) : (
            <>
              <CommentHeader comment={comment} />
              <CommentBody comment={comment} />
            </>
          )}
        </div>
      ))}
    </div>
  )
}

export const CommentBody = (p: { comment: Dailp.CommentFieldsFragment }) => {
  const commentTypeNames: Record<Dailp.CommentType, string> = {
    // ... TS will then make sure you have an entry for everything on the "CommentTag" type that you import from the codegen
    [Dailp.CommentType.Story]: "Story",
    [Dailp.CommentType.Suggestion]: "Suggestion",
    [Dailp.CommentType.Question]: "Question",
  }
  const userName = useUserId()
  const [deleteCommentResult, deleteComment] = Dailp.useDeleteCommentMutation()
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)

  const handleDelete = async () => {
    const handleError = async (error: any) => {
      if (error) {
        console.error(error)
      }
    }
    const commentId = p.comment.id
    if (commentId) {
      try {
        const { error: deleteCommentError } = await deleteComment({
          commentId: {
            commentId: commentId,
          },
        })
        setIsConfirmingDelete(false)
        handleError(deleteCommentError)
      } catch (err) {
        console.error("An unexpected error occurred:", err)
      }
    }
  }

  return (
    <div className={css.commentWrapper}>
      {isConfirmingDelete && (
        <div className={css.overlay}>
          <div className={css.confirmationBox}>
            <p className={css.confirmationText}>
              Are you sure you want to delete this comment?
            </p>

            <div className={css.modalButtonGroup}>
              <Button
                onClick={() => setIsConfirmingDelete(false)}
                style={{
                  backgroundColor: "white",
                  color: "black",
                }}
              >
                Cancel
              </Button>

              <Button onClick={handleDelete}>Confirm</Button>
            </div>
          </div>
        </div>
      )}
      {p.comment.textContent}
      <div className={css.commentFooters}>
        <div
          className={
            p.comment.commentType === Dailp.CommentType.Story
              ? css.tagColorStory
              : p.comment.commentType === Dailp.CommentType.Suggestion
              ? css.tagColorSuggestion
              : css.tagColorQuestion
          }
        >
          {p.comment.commentType
            ? commentTypeNames[p.comment.commentType as Dailp.CommentType]
            : ""}
        </div>
        <div>
          {userName === p.comment.postedBy.id ? (
            <Button
              type="button"
              className={css.deleteButton}
              onClick={() => setIsConfirmingDelete(true)}
            >
              Delete
            </Button>
          ) : (
            ""
          )}
        </div>
        <div>
          {userName === p.comment.postedBy.id ? (
            <CommentEditButton commentId={p.comment.id as string} />
          ) : (
            ""
          )}
        </div>
      </div>
    </div>
  )
}

export const CommentHeader = (p: { comment: Dailp.CommentFieldsFragment }) => {
  return (
    <div className={css.headerStyle}>
      {p.comment.postedBy.displayName} contributed on{" "}
      {p.comment.postedAt.date.formattedDate}
      {p.comment.edited ? " (edited)" : ""}
    </div>
  )
}
