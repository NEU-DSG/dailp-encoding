--- Moves a chapter at path $1 to path $2, along with every subchapter under
--- it, and puts the whole subtree in section $3. Indices are left as they are.
update collection_chapter
set
    chapter_path = case
        when chapter_path = $1 then $2
        else $2 || subpath(chapter_path, nlevel($1))
    end,
    section = $3
where chapter_path <@ $1
